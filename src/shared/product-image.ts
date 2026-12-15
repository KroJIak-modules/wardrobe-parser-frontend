export function normalizeImageSourceUrl(url: string | null | undefined): string | null {
  const raw = (url || "").trim();
  if (!raw) {
    return null;
  }
  if (raw.startsWith("//")) {
    return `https:${raw}`;
  }
  if (
    raw.startsWith("http://")
    || raw.startsWith("https://")
    || raw.startsWith("/")
    || raw.startsWith("blob:")
    || raw.startsWith("data:")
  ) {
    return raw;
  }
  return null;
}

type OptimizeImageOptions = {
  width?: number;
  height?: number;
  quality?: number;
};

export type ProductImageSource = {
  src: string | null;
  srcSet: string | null;
  sizes: string;
};

const withSearchParams = (
  input: URL,
  updater: (params: URLSearchParams) => void
): string => {
  const next = new URL(input.toString());
  updater(next.searchParams);
  return next.toString();
};

export function optimizeImageUrl(
  url: string | null | undefined,
  options: OptimizeImageOptions = {}
): string | null {
  const normalized = normalizeImageSourceUrl(url);
  if (!normalized) {
    return null;
  }
  if (normalized.startsWith("blob:") || normalized.startsWith("data:")) {
    return normalized;
  }
  const width = Math.max(1, Math.floor(options.width ?? 240));
  const height = Math.max(1, Math.floor(options.height ?? 240));
  const quality = Math.max(1, Math.min(100, Math.floor(options.quality ?? 55)));
  try {
    const parsed = new URL(normalized, window.location.origin);
    const host = parsed.hostname.toLowerCase();
    if (host.includes("cdn.shopify.com")) {
      return withSearchParams(parsed, (params) => {
        params.set("width", String(width));
      });
    }
    if (host.includes("images.ctfassets.net") || host.includes("images.prismic.io")) {
      return withSearchParams(parsed, (params) => {
        params.set("w", String(width));
        params.set("h", String(height));
        params.set("q", String(quality));
      });
    }
    if (host.includes("cloudinary.com") || parsed.pathname.includes("/image/upload/")) {
      return normalized;
    }
    if (host.includes("vinted.net")) {
      // Vinted image URLs are signed and can break when arbitrary params are appended.
      return normalized;
    }
    // Do not guess a transformation API for arbitrary hosts: many source URLs are
    // signed or treat unknown query parameters as a different resource.
    return normalized;
  } catch {
    return normalized;
  }
}

// Only Shopify's CDN has a verified width API; leave unknown and signed URLs intact.
const IMAGE_RESIZE_PARAMS = ["width", "w", "q", "quality", "format"];

function stripImageResizeParams(url: string): string {
  try {
    const parsed = new URL(url, window.location.origin);
    IMAGE_RESIZE_PARAMS.forEach((param) => parsed.searchParams.delete(param));
    return parsed.toString();
  } catch {
    return url;
  }
}

/**
 * Сравнивает адреса картинок, игнорируя параметры уменьшения.
 *
 * С адаптивными картинками (srcset) браузер подставляет в currentSrc свой
 * вариант с ?width=, поэтому простое сравнение строк перестаёт работать.
 */
export function matchesImageSource(candidate: string | null | undefined, expected: string | null | undefined): boolean {
  if (!candidate || !expected) {
    return false;
  }

  return stripImageResizeParams(candidate) === stripImageResizeParams(expected);
}

export function getShopifyImageSrcSet(
  url: string | null | undefined,
  options?: { widths?: number[] },
): string | undefined {
  const normalized = normalizeImageSourceUrl(url);
  if (!normalized) return undefined;
  try {
    const parsed = new URL(normalized, window.location.origin);
    if (parsed.hostname.toLowerCase() !== "cdn.shopify.com") return undefined;
    return buildWidthVariants(normalized, options?.widths);
  } catch {
    return undefined;
  }
}

const OWN_PRODUCT_IMAGE_PATH_RE = /^\/api\/v1\/products\/images\/\d+$/;
// Минимальная ширина, которую сервер готов отдать уменьшенной копией.
const MIN_OWN_IMAGE_WIDTH = 64;

/**
 * Источник фотографии товара: адрес для обычных браузеров и набор вариантов
 * по ширине для тех, кто умеет выбирать (srcset).
 *
 * Ширину умеет отдать только Shopify-CDN и наше собственное медиа; чужие
 * и подписанные адреса остаются как есть — добавлять к ним параметры нельзя.
 */
export function buildProductImageSource(
  url: string | null | undefined,
  options: { widths: number[]; sizes: string; fallbackWidth: number; quality?: number; height?: number },
): ProductImageSource {
  const normalized = normalizeImageSourceUrl(url);
  if (!normalized) {
    return { src: null, srcSet: null, sizes: options.sizes };
  }
  const widths = [...new Set(options.widths.map((width) => Math.max(1, Math.floor(width))))].sort((left, right) => left - right);
  const quality = options.quality;
  try {
    const parsed = new URL(normalized, window.location.origin);
    const host = parsed.hostname.toLowerCase();
    if (host.includes("cdn.shopify.com")) {
      return {
        src: optimizeImageUrl(normalized, { width: options.fallbackWidth }),
        srcSet: widths.map((width) => `${optimizeImageUrl(normalized, { width })} ${width}w`).join(", "),
        sizes: options.sizes,
      };
    }
    if (OWN_PRODUCT_IMAGE_PATH_RE.test(parsed.pathname)) {
      const variant = (width: number) => {
        const next = new URL(parsed.toString());
        // Сервер принимает ширину не меньше 64 px: слишком мелкий вариант
        // бесполезен, а запрос с ним отклоняется.
        next.searchParams.set("w", String(Math.max(MIN_OWN_IMAGE_WIDTH, Math.round(width))));
        if (quality !== undefined) {
          next.searchParams.set("q", String(quality));
        }
        return next.toString();
      };
      return {
        src: variant(options.fallbackWidth),
        srcSet: widths.map((width) => `${variant(width)} ${width}w`).join(", "),
        sizes: options.sizes,
      };
    }
    return {
      src: optimizeImageUrl(normalized, {
        width: options.fallbackWidth,
        height: options.height,
        quality,
      }),
      srcSet: null,
      sizes: options.sizes,
    };
  } catch {
    return { src: normalized, srcSet: null, sizes: options.sizes };
  }
}

function buildWidthVariants(normalized: string, widths?: number[]): string {
  const variants = widths?.length
    ? [...new Set(widths.map((width) => Math.max(1, Math.floor(width))))]
    : [480, 640, 960, 1280];
  return variants
    .sort((left, right) => left - right)
    .map((width) => `${optimizeImageUrl(normalized, { width })} ${width}w`)
    .join(", ");
}

export function getProductPrimaryImageUrl(
  product: {
    image_urls?: string[] | null;
  }
,
  options?: OptimizeImageOptions
): string | null {
  return optimizeImageUrl(product.image_urls?.[0], options);
}

/**
 * Ширины вариантов под конкретный размер отображения.
 *
 * Стиль карточки задаёт размер в CSS px, а браузер умножает его на
 * devicePixelRatio. Поэтому берём варианты в 1x, 2x и 3x от этого размера:
 * картинка остаётся резкой на Retina и не тянет лишних мегабайт.
 */
export function productImageWidths(displayWidth: number): number[] {
  const base = Math.max(1, Math.round(displayWidth));
  // Свыше 1600 px варианты не нужны: кадр всё равно показывается мельче,
  // а трафик и время декодирования растут.
  const maxWidth = 1600;
  return [...new Set([
    base,
    Math.min(base * 2, maxWidth),
    Math.min(base * 3, maxWidth),
  ])].filter((width) => width >= base);
}
