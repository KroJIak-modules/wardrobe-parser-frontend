import type {
  AdminCategoryAttachment,
  AdminCategoryTreeNode,
  AdminCustomCatalog,
  AdminFilterTreeNode,
  AdminFiltersCategoriesPayload,
} from "./admin-filters-categories-types";

const SHOWCASE_CATEGORY_ORDER = ["new", "designers", "men", "women", "sale"] as const;
const SHOWCASE_CATEGORY_ORDER_INDEX = new Map<string, number>(
  SHOWCASE_CATEGORY_ORDER.map((slug, index) => [slug, index]),
);

function isCategoryAttachmentAllowed(category: AdminCategoryTreeNode, attachment: AdminCategoryAttachment): boolean {
  if (category.behavior === "new") {
    return attachment.kind === "custom_catalog";
  }
  if (category.behavior === "gender") {
    return attachment.kind === "filter";
  }
  return false;
}

export function normalizeShowcaseCategories(categories: AdminCategoryTreeNode[]): AdminCategoryTreeNode[] {
  return categories
    .map((category) => ({
      ...category,
      attachments: category.attachments.filter((attachment) => isCategoryAttachmentAllowed(category, attachment)),
    }))
    .sort((left, right) => {
      const leftIndex = SHOWCASE_CATEGORY_ORDER_INDEX.get(left.slug) ?? Number.MAX_SAFE_INTEGER;
      const rightIndex = SHOWCASE_CATEGORY_ORDER_INDEX.get(right.slug) ?? Number.MAX_SAFE_INTEGER;
      if (leftIndex !== rightIndex) {
        return leftIndex - rightIndex;
      }
      return left.label.localeCompare(right.label, "ru", { sensitivity: "base" });
    });
}

export function normalizeHiddenProductIds(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return Array.from(
    new Set(
      value
        .map((item) => Number(item))
        .filter((item) => Number.isFinite(item) && item > 0)
        .map((item) => Math.trunc(item)),
    ),
  ).sort((left, right) => left - right);
}

function filterForSaveSignature(node: AdminFilterTreeNode): object {
  return {
    ...node,
    rules: {
      local_category_keywords: node.rules.local_category_keywords,
      title_keywords: node.rules.title_keywords,
      manual_product_ids: node.rules.manual_product_ids,
    },
    children: node.children.map(filterForSaveSignature),
  };
}

function catalogForSaveSignature(catalog: AdminCustomCatalog): object {
  return {
    id: catalog.id,
    slug: catalog.slug,
    label: catalog.label,
    description: catalog.description,
    is_enabled: catalog.is_enabled,
    manual_product_ids: catalog.manual_product_ids,
  };
}

export function buildTaxonomyEditorSaveSignature(input: {
  filters: AdminFilterTreeNode[];
  categories: AdminCategoryTreeNode[];
  custom_catalogs: AdminCustomCatalog[];
  hidden_product_ids: number[];
}): string {
  return JSON.stringify({
    filters: input.filters.map(filterForSaveSignature),
    categories: normalizeShowcaseCategories(input.categories),
    custom_catalogs: input.custom_catalogs.map(catalogForSaveSignature),
    hidden_product_ids: [...input.hidden_product_ids].sort((left, right) => left - right),
  });
}

function flattenFilters(nodes: AdminFilterTreeNode[]): AdminFilterTreeNode[] {
  const result: AdminFilterTreeNode[] = [];
  for (const node of nodes) {
    result.push(node);
    result.push(...flattenFilters(node.children));
  }
  return result;
}

function containsFilter(nodes: AdminFilterTreeNode[], id: number): boolean {
  return nodes.some((node) => node.id === id || containsFilter(node.children, id));
}

export function remapFilterIdByTreePosition(
  previousFilters: AdminFilterTreeNode[],
  nextFilters: AdminFilterTreeNode[],
  filterId: number | null,
): number | null {
  if (filterId === null) {
    return null;
  }
  if (containsFilter(nextFilters, filterId)) {
    return filterId;
  }
  const previousFlat = flattenFilters(previousFilters);
  const index = previousFlat.findIndex((node) => node.id === filterId);
  if (index < 0) {
    return null;
  }
  const nextFlat = flattenFilters(nextFilters);
  return nextFlat[index]?.id ?? null;
}

export function remapCustomCatalogIdByPosition(
  previousCatalogs: AdminCustomCatalog[],
  nextCatalogs: AdminCustomCatalog[],
  catalogId: number | null,
): number | null {
  if (catalogId === null) {
    return null;
  }
  if (nextCatalogs.some((catalog) => catalog.id === catalogId)) {
    return catalogId;
  }
  const index = previousCatalogs.findIndex((catalog) => catalog.id === catalogId);
  if (index < 0) {
    return null;
  }
  return nextCatalogs[index]?.id ?? null;
}

export type AdminFiltersCategoriesSaveInput = Pick<
  AdminFiltersCategoriesPayload,
  "filters" | "categories" | "custom_catalogs" | "hidden_product_ids"
>;
