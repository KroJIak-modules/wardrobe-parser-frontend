import type { SiteCartItem } from "./use-site-cart";
import type { SiteProduct } from "../features/storefront/site-storefront-contracts";

export type SiteProductAvailabilityCode = "in-stock" | "preorder" | "sold-out";
export type SiteProductGender = "men" | "women";

export type SiteProductDetailGalleryItem = {
  id: string;
  imageSrc: string;
  imageSrcSet?: string | null;
  imageSizes?: string;
  thumbSrc: string;
  thumbSrcSet?: string | null;
  thumbSizes?: string;
  thumbWidth: number;
  thumbHeight: number;
  alt: string;
};

export type SiteProductDetailSourceItem = {
  id: string;
  variantId: number;
  label: string;
  priceRub: number | null;
  oldPriceRub?: number | null;
  url: string;
  logoSrc?: string;
  imageUrls: string[];
};

export type SiteProductDetailSourceVariant = {
  id: string;
  size: string;
  sources: readonly SiteProductDetailSourceItem[];
};

export type SiteProductDetailItem = SiteProduct & {
  availabilityCode: SiteProductAvailabilityCode;
  genders: readonly SiteProductGender[];
  sectionIds: readonly string[];
  description: string;
  descriptionPreview?: string;
  sourceUrl: string | null;
  sizes: readonly string[];
  sizeLabel?: string;
  sourceVariants?: readonly SiteProductDetailSourceVariant[];
  gallery: readonly SiteProductDetailGalleryItem[];
};

export function resolveSiteProductDetailSourceVariant(product: SiteProductDetailItem, size: string | null) {
  if (!product.sourceVariants || product.sourceVariants.length === 0) {
    return null;
  }

  if (size) {
    const matchingVariant = product.sourceVariants.find((variant) => variant.size === size);
    if (matchingVariant) {
      return matchingVariant;
    }
  }

  return product.sourceVariants[0] ?? null;
}

export function resolveSiteProductDetailSource(
  product: SiteProductDetailItem,
  size: string | null,
  sourceId?: string | null,
) {
  if (!size) return null;
  const variant = resolveSiteProductDetailSourceVariant(product, size);
  return variant?.sources.find((source) => source.id === sourceId) ?? variant?.sources[0] ?? null;
}

export function resolveSiteProductDetailInitialSourceVariant(product: SiteProductDetailItem, size: string | null) {
  if (!product.sourceVariants || product.sourceVariants.length === 0) {
    return null;
  }

  if (size) {
    return resolveSiteProductDetailSourceVariant(product, size);
  }

  return product.sourceVariants.find((variant) => variant.sources.length > 1) ?? product.sourceVariants[0] ?? null;
}

// Идентификатор источника в карточке: составной id варианта, из которого
// берётся только id источника (`<source id>-<variant id>`).
function siteProductDetailSourceKey(source: SiteProductDetailSourceItem): string {
  const [sourceId] = source.id.split("-");
  return sourceId || source.id;
}

// Сколько разных источников у товара. У объединённого товара размеры
// приходят от разных магазинов, поэтому одного размера с несколькими
// источниками может не быть вовсе.
export function countSiteProductDetailSources(product: SiteProductDetailItem): number {
  const sourceIds = new Set<string>();
  for (const variant of product.sourceVariants ?? []) {
    for (const source of variant.sources) {
      sourceIds.add(siteProductDetailSourceKey(source));
    }
  }
  return sourceIds.size;
}

// Товар с несколькими источниками: клиенту нужно показать окно выбора.
export function hasSiteProductDetailMultipleSources(product: SiteProductDetailItem): boolean {
  return countSiteProductDetailSources(product) > 1;
}

export type SiteProductDetailSourceGroup = {
  key: string;
  variants: { size: string; source: SiteProductDetailSourceItem }[];
};

// Источники одного магазина собираем в одну карточку: у одного магазина
// размеры приходят отдельными вариантами.
export function groupSiteProductDetailSources(product: SiteProductDetailItem): SiteProductDetailSourceGroup[] {
  const groups: SiteProductDetailSourceGroup[] = [];
  for (const variant of product.sourceVariants ?? []) {
    for (const source of variant.sources) {
      const key = `${siteProductDetailSourceKey(source)}|${source.url}`;
      const existing = groups.find((group) => group.key === key);
      if (existing) {
        existing.variants.push({ size: variant.size, source });
        continue;
      }
      groups.push({ key, variants: [{ size: variant.size, source }] });
    }
  }
  return groups;
}

export function resolveSiteProductDetailSourceUrl(
  product: SiteProductDetailItem,
  size: string | null,
  preferredSourceId?: string | null,
) {
  const variant = resolveSiteProductDetailSourceVariant(product, size);
  if (variant) {
    if (preferredSourceId) {
      const matchingSource = variant.sources.find((source) => source.id === preferredSourceId);
      if (matchingSource) {
        return matchingSource.url;
      }
    }

    return variant.sources[0]?.url ?? product.sourceUrl;
  }

  return product.sourceUrl;
}

export function buildSiteCartItemFromProduct(
  product: SiteProductDetailItem,
  size: string,
  preferredSourceId?: string | null,
): SiteCartItem {
  const productPath = `/show/${product.path ?? product.id}`;
  const productUrl = typeof window === "undefined" ? productPath : new URL(productPath, window.location.origin).toString();
  const effectiveSource = resolveSiteProductDetailSource(product, size, preferredSourceId);

  if (!effectiveSource || effectiveSource.priceRub === null) {
    throw new Error("Невозможно добавить товар без цены варианта");
  }

  return {
    id: `cart-variant-${effectiveSource.variantId}`,
    variantId: effectiveSource.variantId,
    quantity: 1,
    snapshot: {
      productId: product.id,
      designerId: product.designerId,
      brand: product.brand,
      name: product.name,
      imageSrc: effectiveSource.imageUrls?.[0] ?? product.imageSrc,
      imageAlt: product.imageAlt,
      availabilityLabel: product.availability,
      availabilityCode: product.availabilityCode === "sold-out" ? "preorder" : product.availabilityCode,
      priceRub: effectiveSource.priceRub,
      oldPriceRub: effectiveSource.oldPriceRub ?? null,
      size,
      sourceUrl: effectiveSource.url ?? resolveSiteProductDetailSourceUrl(product, size, preferredSourceId) ?? productUrl,
      productUrl,
    },
  };
}
