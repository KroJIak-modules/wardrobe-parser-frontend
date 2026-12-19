import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchAdminFilterAssignmentRebuildStatus,
  fetchAdminFiltersCategoriesManualProducts,
  fetchAdminFiltersCategoriesState,
  requestAdminFilterAssignmentRebuild,
  revealAdminProductVisibility,
  saveAdminFiltersCategoriesState,
  searchAdminFiltersCategoriesProductLibrary,
} from "../admin-filters-categories-api";
import {
  buildTaxonomyEditorSaveSignature,
  normalizeHiddenProductIds,
  normalizeShowcaseCategories,
  remapCustomCatalogIdByPosition,
  remapFilterIdByTreePosition,
} from "../admin-filters-categories-state";
import type {
  AdminCategoryAttachment,
  AdminCategoryTreeNode,
  AdminCustomCatalog,
  AdminDesignerDirectoryItem,
  AdminFilterAssignmentRebuildStatus,
  AdminFilterTreeNode,
  AdminFiltersCategoriesPayload,
  AdminRuleManualProduct,
} from "../admin-filters-categories-types";

type RuleKeywordScope = "local_category_keywords" | "title_keywords";

const DEFAULT_FILTER_LABEL = "Новый фильтр";
const DEFAULT_CUSTOM_CATALOG_LABEL = "Новый кастомный каталог";
const MANUAL_PRODUCTS_PAGE_SIZE = 12;
const DEFAULT_FILTER_ASSIGNMENT_REBUILD_STATUS: AdminFilterAssignmentRebuildStatus = {
  state: "idle",
  target_revision: 0,
  applied_revision: 0,
  rebuild_total_products: 0,
  rebuild_processed_products: 0,
  progress_percent: 0,
  rebuild_requested_at: null,
  rebuild_started_at: null,
  rebuild_completed_at: null,
  last_error: null,
};

function findFilterById(nodes: AdminFilterTreeNode[], id: number | null): AdminFilterTreeNode | null {
  if (id === null) {
    return null;
  }
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }
    const nested = findFilterById(node.children, id);
    if (nested) {
      return nested;
    }
  }
  return null;
}

function findCategoryById(nodes: AdminCategoryTreeNode[], id: number | null): AdminCategoryTreeNode | null {
  if (id === null) {
    return null;
  }
  return nodes.find((node) => node.id === id) ?? null;
}

function findCustomCatalogById(nodes: AdminCustomCatalog[], id: number | null): AdminCustomCatalog | null {
  if (id === null) {
    return null;
  }
  return nodes.find((node) => node.id === id) ?? null;
}

function flattenFilters(nodes: AdminFilterTreeNode[]): AdminFilterTreeNode[] {
  const result: AdminFilterTreeNode[] = [];
  for (const node of nodes) {
    result.push(node);
    result.push(...flattenFilters(node.children));
  }
  return result;
}

function normalizeFilterManualProducts(nodes: AdminFilterTreeNode[]): AdminFilterTreeNode[] {
  return nodes.map((node) => ({
    ...node,
    rules: {
      ...node.rules,
      manual_product_ids: Array.isArray(node.rules.manual_product_ids)
        ? node.rules.manual_product_ids
        : node.rules.manual_products.map((item) => item.product_id),
    },
    children: normalizeFilterManualProducts(node.children),
  }));
}

function normalizeCatalogManualProducts(catalogs: AdminCustomCatalog[]): AdminCustomCatalog[] {
  return catalogs.map((catalog) => ({
    ...catalog,
    manual_product_ids: Array.isArray(catalog.manual_product_ids)
      ? catalog.manual_product_ids
      : catalog.manual_products.map((item) => item.product_id),
  }));
}

function mergeManualProducts(
  productIds: number[],
  preferred: AdminRuleManualProduct[],
  fallback: AdminRuleManualProduct[],
): AdminRuleManualProduct[] {
  const allowed = new Set(productIds);
  const byId = new Map<number, AdminRuleManualProduct>();
  for (const item of fallback) {
    if (allowed.has(item.product_id)) {
      byId.set(item.product_id, item);
    }
  }
  for (const item of preferred) {
    if (allowed.has(item.product_id)) {
      byId.set(item.product_id, item);
    }
  }
  return productIds.flatMap((productId) => {
    const item = byId.get(productId);
    return item ? [item] : [];
  });
}

function mergeServerFilters(previous: AdminFilterTreeNode[], server: AdminFilterTreeNode[]): AdminFilterTreeNode[] {
  const previousById = new Map(flattenFilters(previous).map((node) => [node.id, node]));
  const previousBySlug = new Map(
    flattenFilters(previous)
      .filter((node) => Boolean(node.slug))
      .map((node) => [String(node.slug), node]),
  );
  const mergeNode = (node: AdminFilterTreeNode): AdminFilterTreeNode => {
    const previousNode = previousById.get(node.id) ?? (node.slug ? previousBySlug.get(node.slug) : undefined);
    return {
      ...node,
      rules: {
        ...node.rules,
        manual_products: mergeManualProducts(
          node.rules.manual_product_ids,
          node.rules.manual_products,
          previousNode?.rules.manual_products ?? [],
        ),
      },
      children: node.children.map(mergeNode),
    };
  };
  return server.map(mergeNode);
}

function mergeServerCatalogs(previous: AdminCustomCatalog[], server: AdminCustomCatalog[]): AdminCustomCatalog[] {
  const previousById = new Map(previous.map((catalog) => [catalog.id, catalog]));
  const previousBySlug = new Map(
    previous
      .filter((catalog) => Boolean(catalog.slug))
      .map((catalog) => [String(catalog.slug), catalog]),
  );
  return server.map((catalog) => {
    const previousCatalog = previousById.get(catalog.id) ?? (catalog.slug ? previousBySlug.get(catalog.slug) : undefined);
    return {
      ...catalog,
      manual_products: mergeManualProducts(
        catalog.manual_product_ids,
        catalog.manual_products,
        previousCatalog?.manual_products ?? [],
      ),
    };
  });
}

function collectRootMultifilterIds(nodes: AdminFilterTreeNode[]): Set<number> {
  return new Set(
    nodes
      .filter((node) => node.children.length > 0)
      .map((node) => node.id),
  );
}

function normalizeMobileMenuPairs(nodes: AdminFilterTreeNode[]): AdminFilterTreeNode[] {
  const rootMultifilterIds = collectRootMultifilterIds(nodes);
  const pairById = new Map<number, number | null>();
  for (const node of nodes) {
    pairById.set(
      node.id,
      rootMultifilterIds.has(node.id) && Number.isFinite(node.mobile_pair_root_id)
        ? Number(node.mobile_pair_root_id)
        : null,
    );
  }

  const rewrite = (items: AdminFilterTreeNode[], isRootLevel: boolean): AdminFilterTreeNode[] => (
    items.map((node) => {
      const nextChildren = rewrite(node.children, false);
      const isRootMultifilter = isRootLevel && nextChildren.length > 0;
      const currentPairId = isRootMultifilter ? pairById.get(node.id) ?? null : null;
      const isMutualPair =
        currentPairId !== null
        && currentPairId !== node.id
        && rootMultifilterIds.has(currentPairId)
        && (pairById.get(currentPairId) ?? null) === node.id;
      return {
        ...node,
        mobile_pair_root_id: isMutualPair ? currentPairId : null,
        children: nextChildren,
      };
    })
  );

  return rewrite(nodes, true);
}

function isMultifilterNode(node: AdminFilterTreeNode): boolean {
  return node.children.length > 0;
}

function updateFilterById(
  nodes: AdminFilterTreeNode[],
  id: number,
  updater: (node: AdminFilterTreeNode) => AdminFilterTreeNode
): AdminFilterTreeNode[] {
  return nodes.map((node) => {
    if (node.id === id) {
      return updater(node);
    }
    if (node.children.length === 0) {
      return node;
    }
    return {
      ...node,
      children: updateFilterById(node.children, id, updater),
    };
  });
}

function setRootMobilePair(nodes: AdminFilterTreeNode[], filterId: number, pairRootId: number | null): AdminFilterTreeNode[] {
  const currentNode = nodes.find((node) => node.id === filterId) ?? null;
  if (!currentNode || currentNode.children.length === 0) {
    return normalizeMobileMenuPairs(nodes);
  }

  const nextPairRootId = pairRootId && pairRootId !== filterId ? pairRootId : null;
  const targetNode = nextPairRootId !== null ? nodes.find((node) => node.id === nextPairRootId) ?? null : null;
  if (nextPairRootId !== null && (!targetNode || targetNode.children.length === 0)) {
    return normalizeMobileMenuPairs(nodes);
  }

  let nextNodes = nodes.map((node) => {
    if (node.id === filterId) {
      return { ...node, mobile_pair_root_id: nextPairRootId };
    }
    if (node.mobile_pair_root_id === filterId || (nextPairRootId !== null && node.mobile_pair_root_id === nextPairRootId)) {
      return { ...node, mobile_pair_root_id: null };
    }
    return node;
  });

  if (nextPairRootId !== null) {
    nextNodes = nextNodes.map((node) => (
      node.id === nextPairRootId
        ? { ...node, mobile_pair_root_id: filterId }
        : node
    ));
  }

  return normalizeMobileMenuPairs(nextNodes);
}

function updateCategoryById(
  nodes: AdminCategoryTreeNode[],
  id: number,
  updater: (node: AdminCategoryTreeNode) => AdminCategoryTreeNode
): AdminCategoryTreeNode[] {
  return nodes.map((node) => (node.id === id ? updater(node) : node));
}

function updateCustomCatalogById(
  nodes: AdminCustomCatalog[],
  id: number,
  updater: (node: AdminCustomCatalog) => AdminCustomCatalog
): AdminCustomCatalog[] {
  return nodes.map((node) => (node.id === id ? updater(node) : node));
}

function removeFilterById(nodes: AdminFilterTreeNode[], id: number): AdminFilterTreeNode[] {
  return nodes
    .filter((node) => node.id !== id)
    .map((node) => {
      if (node.children.length === 0) {
        return node;
      }
      return {
        ...node,
        children: removeFilterById(node.children, id),
      };
    });
}

function appendFilterNode(
  nodes: AdminFilterTreeNode[],
  parentId: number | null,
  newNode: AdminFilterTreeNode
): AdminFilterTreeNode[] {
  if (parentId === null) {
    return [...nodes, newNode];
  }
  return nodes.map((node) => {
    if (node.id === parentId) {
      return {
        ...node,
        children: [...node.children, newNode],
      };
    }
    if (node.children.length === 0) {
      return node;
    }
    return {
      ...node,
      children: appendFilterNode(node.children, parentId, newNode),
    };
  });
}

function getMaxFilterId(nodes: AdminFilterTreeNode[]): number {
  return nodes.reduce((maxId, node) => {
    const childMax = getMaxFilterId(node.children);
    return Math.max(maxId, node.id, childMax);
  }, 0);
}

function getMaxCustomCatalogId(nodes: AdminCustomCatalog[]): number {
  return nodes.reduce((maxId, node) => Math.max(maxId, node.id), 0);
}

function hasFilterNode(nodes: AdminFilterTreeNode[], id: number): boolean {
  for (const node of nodes) {
    if (node.id === id) {
      return true;
    }
    if (hasFilterNode(node.children, id)) {
      return true;
    }
  }
  return false;
}

function detachFilterNode(
  nodes: AdminFilterTreeNode[],
  id: number
): { nextNodes: AdminFilterTreeNode[]; detachedNode: AdminFilterTreeNode | null } {
  let detachedNode: AdminFilterTreeNode | null = null;
  const nextNodes = nodes
    .filter((node) => {
      if (node.id === id) {
        detachedNode = node;
        return false;
      }
      return true;
    })
    .map((node) => {
      if (detachedNode) {
        return node;
      }
      const nested = detachFilterNode(node.children, id);
      if (!nested.detachedNode) {
        return node;
      }
      detachedNode = nested.detachedNode;
      return {
        ...node,
        children: nested.nextNodes,
      };
    });
  return { nextNodes, detachedNode };
}

function insertFilterNodeBefore(
  nodes: AdminFilterTreeNode[],
  targetId: number,
  insertedNode: AdminFilterTreeNode
): AdminFilterTreeNode[] {
  const nextNodes: AdminFilterTreeNode[] = [];
  for (const node of nodes) {
    if (node.id === targetId) {
      nextNodes.push(insertedNode, node);
      continue;
    }
    if (hasFilterNode(node.children, targetId)) {
      nextNodes.push({
        ...node,
        children: insertFilterNodeBefore(node.children, targetId, insertedNode),
      });
      continue;
    }
    nextNodes.push(node);
  }
  return nextNodes;
}

function insertFilterNodeAsChild(
  nodes: AdminFilterTreeNode[],
  targetId: number,
  insertedNode: AdminFilterTreeNode
): AdminFilterTreeNode[] {
  return nodes.map((node) => {
    if (node.id === targetId) {
      return {
        ...node,
        children: [...node.children, insertedNode],
      };
    }
    if (node.children.length === 0) {
      return node;
    }
    return {
      ...node,
      children: insertFilterNodeAsChild(node.children, targetId, insertedNode),
    };
  });
}

function updateManualProductInFilters(
  nodes: AdminFilterTreeNode[],
  productId: number,
  updater: (item: AdminRuleManualProduct) => AdminRuleManualProduct
): AdminFilterTreeNode[] {
  return nodes.map((node) => ({
    ...node,
    rules: {
      ...node.rules,
      manual_products: node.rules.manual_products.map((item) => (
        item.product_id === productId ? updater(item) : item
      )),
    },
    children: updateManualProductInFilters(node.children, productId, updater),
  }));
}

function moveFlatNodeBefore<T extends { id: number }>(nodes: T[], draggedId: number, targetId: number): T[] {
  if (draggedId === targetId) {
    return nodes;
  }
  const draggedNode = nodes.find((node) => node.id === draggedId);
  if (!draggedNode) {
    return nodes;
  }
  const nextNodes = nodes.filter((node) => node.id !== draggedId);
  const targetIndex = nextNodes.findIndex((node) => node.id === targetId);
  if (targetIndex < 0) {
    return nodes;
  }
  nextNodes.splice(targetIndex, 0, draggedNode);
  return nextNodes;
}

function moveFlatNodeToEnd<T extends { id: number }>(nodes: T[], draggedId: number): T[] {
  const draggedNode = nodes.find((node) => node.id === draggedId);
  if (!draggedNode) {
    return nodes;
  }
  return [...nodes.filter((node) => node.id !== draggedId), draggedNode];
}

function mergeProductLookup(previous: Record<number, AdminRuleManualProduct>, items: AdminRuleManualProduct[]) {
  const next = { ...previous };
  for (const item of items) {
    next[item.product_id] = item;
  }
  return next;
}

function applyVisibility(items: AdminRuleManualProduct[], hiddenProductIds: Set<number>): AdminRuleManualProduct[] {
  return items.map((item) => {
    // Ручное скрытие живёт отдельным флагом, а скрытие брендом или
    // источником — другое дело: у такого товара свой visibility_status.
    const isManuallyHidden = hiddenProductIds.has(item.product_id);
    const hiddenByBrandOrSource = item.visibility_status === "hidden" && item.is_manually_hidden !== true;
    return {
      ...item,
      is_manually_hidden: isManuallyHidden,
      visibility_status: isManuallyHidden || hiddenByBrandOrSource ? "hidden" : "visible",
    };
  });
}

function buildCategoryAttachment(kind: AdminCategoryAttachment["kind"], refId: number, categoryId: number): AdminCategoryAttachment {
  return {
    id: `cat-${categoryId}-${kind}-${refId}`,
    kind,
    ref_id: refId,
    hidden_node_ids: [],
  };
}

function normalizeFilterAssignmentRebuildStatus(value: unknown): AdminFilterAssignmentRebuildStatus {
  if (!value || typeof value !== "object") {
    return DEFAULT_FILTER_ASSIGNMENT_REBUILD_STATUS;
  }
  const payload = value as Partial<AdminFilterAssignmentRebuildStatus>;
  const state = payload.state === "queued" || payload.state === "running" ? payload.state : "idle";
  const normalizeNumber = (input: unknown) => {
    const candidate = Number(input);
    return Number.isFinite(candidate) && candidate >= 0 ? Math.trunc(candidate) : 0;
  };
  const normalizeDate = (input: unknown) => {
    const text = String(input ?? "").trim();
    return text || null;
  };
  const normalizeError = (input: unknown) => {
    const text = String(input ?? "").trim();
    return text || null;
  };
  return {
    state,
    target_revision: normalizeNumber(payload.target_revision),
    applied_revision: normalizeNumber(payload.applied_revision),
    rebuild_total_products: normalizeNumber(payload.rebuild_total_products),
    rebuild_processed_products: normalizeNumber(payload.rebuild_processed_products),
    progress_percent: Math.min(100, normalizeNumber(payload.progress_percent)),
    rebuild_requested_at: normalizeDate(payload.rebuild_requested_at),
    rebuild_started_at: normalizeDate(payload.rebuild_started_at),
    rebuild_completed_at: normalizeDate(payload.rebuild_completed_at),
    last_error: normalizeError(payload.last_error),
  };
}

function setFilterRestrictByGenderById(
  nodes: AdminFilterTreeNode[],
  id: number,
  restrictByGender: boolean
): AdminFilterTreeNode[] {
  return updateFilterById(nodes, id, (node) => ({
    ...node,
    restrict_by_gender: restrictByGender,
  }));
}

export function useAdminFiltersCategories(onToast?: (message: string) => void) {
  const [loading, setLoading] = useState<boolean>(true);
  const [filters, setFilters] = useState<AdminFilterTreeNode[]>([]);
  const [categories, setCategories] = useState<AdminCategoryTreeNode[]>([]);
  const [customCatalogs, setCustomCatalogs] = useState<AdminCustomCatalog[]>([]);
  const [designerDirectory, setDesignerDirectory] = useState<AdminDesignerDirectoryItem[]>([]);
  const [filterAssignmentRebuildStatus, setFilterAssignmentRebuildStatus] = useState<AdminFilterAssignmentRebuildStatus>(
    DEFAULT_FILTER_ASSIGNMENT_REBUILD_STATUS
  );
  const [filterAssignmentRebuildSubmitting, setFilterAssignmentRebuildSubmitting] = useState<boolean>(false);
  const [productLookup, setProductLookup] = useState<Record<number, AdminRuleManualProduct>>({});
  const [selectedFilterId, setSelectedFilterId] = useState<number | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [selectedCustomCatalogId, setSelectedCustomCatalogId] = useState<number | null>(null);
  const [manualSearchInput, setManualSearchInput] = useState<string>("");
  const [manualSearchLoading, setManualSearchLoading] = useState<boolean>(false);
  const [manualSearchResults, setManualSearchResults] = useState<AdminRuleManualProduct[]>([]);
  const [catalogSearchInput, setCatalogSearchInput] = useState<string>("");
  const [catalogSearchLoading, setCatalogSearchLoading] = useState<boolean>(false);
  const [catalogSearchResults, setCatalogSearchResults] = useState<AdminRuleManualProduct[]>([]);
  const [hiddenProductIds, setHiddenProductIds] = useState<number[]>([]);
  const [manualProductsLoadingMore, setManualProductsLoadingMore] = useState<Record<string, boolean>>({});
  const manualProductsLoadingMoreRef = useRef<Set<string>>(new Set());
  const hasHydratedRef = useRef(false);
  const lastSavedSignatureRef = useRef<string>("");
  const lastSaveErrorMessageRef = useRef<string>("");
  const latestSaveInputRef = useRef<{
    input: Pick<AdminFiltersCategoriesPayload, "filters" | "categories" | "custom_catalogs" | "hidden_product_ids">;
    signature: string;
  } | null>(null);
  const saveInFlightRef = useRef(false);
  const saveQueuedRef = useRef(false);
  const performSaveRef = useRef<() => Promise<void>>(async () => {});
  const deferredManualSearchInput = useDeferredValue(manualSearchInput);
  const deferredCatalogSearchInput = useDeferredValue(catalogSearchInput);
  const hiddenProductIdSet = useMemo(() => new Set(hiddenProductIds), [hiddenProductIds]);

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      try {
        const payload: AdminFiltersCategoriesPayload = await fetchAdminFiltersCategoriesState();
        if (!active) {
          return;
        }
        const nextFilters = normalizeMobileMenuPairs(
          normalizeFilterManualProducts(Array.isArray(payload.filters) ? payload.filters : []),
        );
        const nextCategories = normalizeShowcaseCategories(Array.isArray(payload.categories) ? payload.categories : []);
        const nextCustomCatalogs = normalizeCatalogManualProducts(
          Array.isArray(payload.custom_catalogs) ? payload.custom_catalogs : [],
        );
        const nextDesignerDirectory = Array.isArray(payload.designer_directory) ? payload.designer_directory : [];
        const nextFilterAssignmentRebuildStatus = normalizeFilterAssignmentRebuildStatus(payload.filter_assignment_rebuild);
        const nextHiddenProductIds = normalizeHiddenProductIds(payload.hidden_product_ids);
        setFilters(nextFilters);
        setCategories(nextCategories);
        setCustomCatalogs(nextCustomCatalogs);
        setDesignerDirectory(nextDesignerDirectory);
        setFilterAssignmentRebuildStatus(nextFilterAssignmentRebuildStatus);
        setHiddenProductIds(nextHiddenProductIds);
        setProductLookup(
          mergeProductLookup(
            {},
            [
              ...nextFilters.flatMap((node) => flattenFilters([node]).flatMap((item) => item.rules.manual_products)),
              ...nextCustomCatalogs.flatMap((catalog) => catalog.manual_products),
            ],
          )
        );
        lastSavedSignatureRef.current = buildTaxonomyEditorSaveSignature({
          filters: nextFilters,
          categories: nextCategories,
          custom_catalogs: nextCustomCatalogs,
          hidden_product_ids: nextHiddenProductIds,
        });
        hasHydratedRef.current = true;
      } catch {
        if (active) {
          setFilters([]);
          setCategories([]);
          setCustomCatalogs([]);
          setDesignerDirectory([]);
          setFilterAssignmentRebuildStatus(DEFAULT_FILTER_ASSIGNMENT_REBUILD_STATUS);
          setHiddenProductIds([]);
          setProductLookup({});
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const performSave = async () => {
    if (saveInFlightRef.current) {
      saveQueuedRef.current = true;
      return;
    }
    const current = latestSaveInputRef.current;
    if (!current || current.signature === lastSavedSignatureRef.current) {
      return;
    }
    saveInFlightRef.current = true;
    try {
      const payload = await saveAdminFiltersCategoriesState(current.input);
      lastSaveErrorMessageRef.current = "";
      const serverFilters = normalizeMobileMenuPairs(
        normalizeFilterManualProducts(Array.isArray(payload.filters) ? payload.filters : []),
      );
      const serverCategories = normalizeShowcaseCategories(Array.isArray(payload.categories) ? payload.categories : []);
      const serverCatalogs = normalizeCatalogManualProducts(
        Array.isArray(payload.custom_catalogs) ? payload.custom_catalogs : [],
      );
      const serverHiddenProductIds = normalizeHiddenProductIds(payload.hidden_product_ids);
      const serverSignature = buildTaxonomyEditorSaveSignature({
        filters: serverFilters,
        categories: serverCategories,
        custom_catalogs: serverCatalogs,
        hidden_product_ids: serverHiddenProductIds,
      });
      const latestSignature = latestSaveInputRef.current?.signature ?? current.signature;
      setFilterAssignmentRebuildStatus(normalizeFilterAssignmentRebuildStatus(payload.filter_assignment_rebuild));
      if (latestSignature === current.signature) {
        // Локальных правок во время запроса не было: принимаем ответ сервера
        // целиком, чтобы получить актуальные id, slug, счётчики и назначения.
        lastSavedSignatureRef.current = serverSignature;
        const mergedFilters = mergeServerFilters(filters, serverFilters);
        const mergedCatalogs = mergeServerCatalogs(customCatalogs, serverCatalogs);
        setFilters(mergedFilters);
        setCategories(serverCategories);
        setCustomCatalogs(mergedCatalogs);
        setHiddenProductIds(serverHiddenProductIds);
        if (Array.isArray(payload.designer_directory)) {
          setDesignerDirectory(payload.designer_directory);
        }
        setSelectedFilterId((prev) => remapFilterIdByTreePosition(current.input.filters, serverFilters, prev));
        setSelectedCustomCatalogId((prev) => remapCustomCatalogIdByPosition(current.input.custom_catalogs, serverCatalogs, prev));
        setProductLookup((prev) => mergeProductLookup(prev, [
          ...mergedFilters.flatMap((node) => flattenFilters([node]).flatMap((item) => item.rules.manual_products)),
          ...mergedCatalogs.flatMap((catalog) => catalog.manual_products),
        ]));
      } else {
        lastSavedSignatureRef.current = current.signature;
        if (latestSignature !== current.signature) {
          saveQueuedRef.current = true;
        }
      }
    } catch (error: unknown) {
      console.error("Failed to save showcase taxonomy editor state", error);
      const message = error instanceof Error && error.message.trim()
        ? error.message
        : "Не удалось сохранить изменения структуры витрины";
      if (message !== lastSaveErrorMessageRef.current) {
        lastSaveErrorMessageRef.current = message;
        onToast?.(message);
      }
    } finally {
      saveInFlightRef.current = false;
      if (saveQueuedRef.current) {
        saveQueuedRef.current = false;
        if (latestSaveInputRef.current && latestSaveInputRef.current.signature !== lastSavedSignatureRef.current) {
          void performSaveRef.current();
        }
      }
    }
  };
  performSaveRef.current = performSave;

  useEffect(() => {
    if (loading || !hasHydratedRef.current) {
      return;
    }
    const normalizedCategories = normalizeShowcaseCategories(categories);
    const saveInput = {
      filters,
      categories: normalizedCategories,
      custom_catalogs: customCatalogs,
      hidden_product_ids: [...hiddenProductIds].sort((left, right) => left - right),
    };
    const signature = buildTaxonomyEditorSaveSignature(saveInput);
    latestSaveInputRef.current = { input: saveInput, signature };
    if (signature === lastSavedSignatureRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      void performSaveRef.current();
    }, 700);

    return () => window.clearTimeout(timer);
  }, [categories, customCatalogs, filters, hiddenProductIds, loading]);

  useEffect(() => {
    if (loading) {
      return;
    }
    let cancelled = false;
    const refreshStatus = async () => {
      try {
        const payload = await fetchAdminFilterAssignmentRebuildStatus();
        if (!cancelled) {
          setFilterAssignmentRebuildStatus(normalizeFilterAssignmentRebuildStatus(payload));
        }
      } catch {
        // Keep the latest known state; the button should not flicker on transient poll errors.
      }
    };
    void refreshStatus();
    const intervalMs = filterAssignmentRebuildStatus.state === "idle" ? 5000 : 2000;
    const timer = window.setInterval(() => {
      void refreshStatus();
    }, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [filterAssignmentRebuildStatus.state, loading]);

  const flatFilters = useMemo(() => flattenFilters(filters), [filters]);
  const rootMultifilterOptions = useMemo(
    () => filters
      .filter((node) => node.children.length > 0)
      .map((node) => ({ id: node.id, label: node.label.trim() || "Без названия" })),
    [filters],
  );
  const selectedFilter = useMemo(() => findFilterById(filters, selectedFilterId), [filters, selectedFilterId]);
  const selectedCategory = useMemo(() => findCategoryById(categories, selectedCategoryId), [categories, selectedCategoryId]);
  const selectedCustomCatalog = useMemo(
    () => findCustomCatalogById(customCatalogs, selectedCustomCatalogId),
    [customCatalogs, selectedCustomCatalogId]
  );

  useEffect(() => {
    setManualSearchInput("");
    setManualSearchResults([]);
    setManualSearchLoading(false);
  }, [selectedFilterId]);

  useEffect(() => {
    setCatalogSearchInput("");
    setCatalogSearchResults([]);
    setCatalogSearchLoading(false);
  }, [selectedCustomCatalogId]);

  useEffect(() => {
    if (!selectedFilter || deferredManualSearchInput.trim().length === 0) {
      setManualSearchLoading(false);
      setManualSearchResults([]);
      return;
    }
    const assignedIds = new Set(selectedFilter.rules.manual_product_ids);
    let aborted = false;
    setManualSearchLoading(true);
    const timer = window.setTimeout(() => {
      void (async () => {
        const items = await searchAdminFiltersCategoriesProductLibrary(deferredManualSearchInput, 8);
        if (aborted) {
          return;
        }
        const normalizedItems = applyVisibility(items, hiddenProductIdSet).filter((item) => !assignedIds.has(item.product_id));
        setProductLookup((prev) => mergeProductLookup(prev, normalizedItems));
        setManualSearchResults(normalizedItems);
        setManualSearchLoading(false);
      })().catch(() => {
        if (!aborted) {
          setManualSearchResults([]);
          setManualSearchLoading(false);
        }
      });
    }, 180);
    return () => {
      aborted = true;
      window.clearTimeout(timer);
    };
  }, [deferredManualSearchInput, hiddenProductIdSet, selectedFilter]);

  useEffect(() => {
    if (!selectedCustomCatalog || deferredCatalogSearchInput.trim().length === 0) {
      setCatalogSearchLoading(false);
      setCatalogSearchResults([]);
      return;
    }
    const assignedIds = new Set(selectedCustomCatalog.manual_product_ids);
    let aborted = false;
    setCatalogSearchLoading(true);
    const timer = window.setTimeout(() => {
      void (async () => {
        const items = await searchAdminFiltersCategoriesProductLibrary(deferredCatalogSearchInput, 8);
        if (aborted) {
          return;
        }
        const normalizedItems = applyVisibility(items, hiddenProductIdSet).filter((item) => !assignedIds.has(item.product_id));
        setProductLookup((prev) => mergeProductLookup(prev, normalizedItems));
        setCatalogSearchResults(normalizedItems);
        setCatalogSearchLoading(false);
      })().catch(() => {
        if (!aborted) {
          setCatalogSearchResults([]);
          setCatalogSearchLoading(false);
        }
      });
    }, 180);
    return () => {
      aborted = true;
      window.clearTimeout(timer);
    };
  }, [deferredCatalogSearchInput, hiddenProductIdSet, selectedCustomCatalog]);

  const addKeyword = (scope: RuleKeywordScope, raw: string) => {
    const keyword = raw.trim().toLowerCase();
    if (!selectedFilterId || !keyword) {
      return;
    }
    setFilters((prev) =>
      updateFilterById(prev, selectedFilterId, (node) => {
        if (isMultifilterNode(node) || node.rules[scope].includes(keyword)) {
          return node;
        }
        return {
          ...node,
          rules: {
            ...node.rules,
            [scope]: [...node.rules[scope], keyword],
          },
        };
      })
    );
  };

  const removeKeyword = (scope: RuleKeywordScope, keyword: string) => {
    if (!selectedFilterId) {
      return;
    }
    setFilters((prev) =>
      updateFilterById(prev, selectedFilterId, (node) => {
        if (isMultifilterNode(node)) {
          return node;
        }
        return {
          ...node,
          rules: {
            ...node.rules,
            [scope]: node.rules[scope].filter((item) => item !== keyword),
          },
        };
      })
    );
  };

  const addManualProduct = (productId: number) => {
    if (!selectedFilterId) {
      return;
    }
    const product = productLookup[productId];
    if (!product) {
      return;
    }
    setFilters((prev) =>
      updateFilterById(prev, selectedFilterId, (node) => {
        if (isMultifilterNode(node) || node.rules.manual_product_ids.includes(productId)) {
          return node;
        }
        return {
          ...node,
          rules: {
            ...node.rules,
            manual_product_ids: [...node.rules.manual_product_ids, productId],
            manual_products: [...node.rules.manual_products, product],
          },
        };
      })
    );
  };

  const removeManualProduct = (productId: number) => {
    if (!selectedFilterId) {
      return;
    }
    setFilters((prev) =>
      updateFilterById(prev, selectedFilterId, (node) => {
        if (isMultifilterNode(node)) {
          return node;
        }
        return {
          ...node,
          rules: {
            ...node.rules,
            manual_product_ids: node.rules.manual_product_ids.filter((id) => id !== productId),
            manual_products: node.rules.manual_products.filter((item) => item.product_id !== productId),
          },
        };
      })
    );
  };

  const addCustomCatalogProduct = (productId: number) => {
    if (!selectedCustomCatalogId) {
      return;
    }
    const product = productLookup[productId];
    if (!product) {
      return;
    }
    setCustomCatalogs((prev) =>
      updateCustomCatalogById(prev, selectedCustomCatalogId, (catalog) => {
        if (catalog.manual_product_ids.includes(productId)) {
          return catalog;
        }
        return {
          ...catalog,
          manual_product_ids: [...catalog.manual_product_ids, productId],
          manual_products: [...catalog.manual_products, product],
        };
      })
    );
  };

  const removeCustomCatalogProduct = (productId: number) => {
    if (!selectedCustomCatalogId) {
      return;
    }
    setCustomCatalogs((prev) =>
      updateCustomCatalogById(prev, selectedCustomCatalogId, (catalog) => ({
        ...catalog,
        manual_product_ids: catalog.manual_product_ids.filter((id) => id !== productId),
        manual_products: catalog.manual_products.filter((item) => item.product_id !== productId),
      }))
    );
  };

  const updateLocalProductVisibility = (
    productId: number,
    patch: Pick<AdminRuleManualProduct, "is_manually_hidden" | "visibility_status">,
  ) => {
    setProductLookup((prev) => {
      const item = prev[productId];
      if (!item) {
        return prev;
      }
      return {
        ...prev,
        [productId]: { ...item, ...patch },
      };
    });
    setManualSearchResults((prev) => prev.map((item) => (
      item.product_id === productId ? { ...item, ...patch } : item
    )));
    setCatalogSearchResults((prev) => prev.map((item) => (
      item.product_id === productId ? { ...item, ...patch } : item
    )));
    setFilters((prev) =>
      updateManualProductInFilters(prev, productId, (item) => ({
        ...item,
        ...patch,
      }))
    );
    setCustomCatalogs((prev) => prev.map((catalog) => ({
      ...catalog,
      manual_products: catalog.manual_products.map((item) => (
        item.product_id === productId ? { ...item, ...patch } : item
      )),
    })));
  };

  const toggleManualProductHidden = (
    productId: number,
    isManuallyHidden?: boolean | null,
    visibilityStatus?: "visible" | "hidden" | null,
  ) => {
    if (visibilityStatus === "hidden" && !isManuallyHidden) {
      // Товар скрыт брендом или дизайнером: личное раскрытие включает
      // группу обратно, а остальные её товары остаются скрытыми.
      void revealAdminProductVisibility(productId).then((payload) => {
        const nextVisibility = String(payload.visibility_status || "").trim().toLowerCase() === "visible"
          ? "visible"
          : "hidden";
        updateLocalProductVisibility(productId, {
          is_manually_hidden: Boolean(payload.is_manually_hidden),
          visibility_status: nextVisibility,
        });
        onToast?.(nextVisibility === "visible" ? "Товар открыт" : "Товар скрыт правилами источника");
      }).catch((error: unknown) => {
        onToast?.(error instanceof Error ? error.message : "Не удалось открыть товар");
      });
      return;
    }
    const currentlyHidden = Boolean(isManuallyHidden);
    const nextVisibility = currentlyHidden ? "visible" : "hidden";
    const nextManual = !currentlyHidden;
    setHiddenProductIds((prev) => {
      const next = new Set(prev);
      if (nextVisibility === "hidden") {
        next.add(productId);
      } else {
        next.delete(productId);
      }
      return Array.from(next.values()).sort((left, right) => left - right);
    });
    updateLocalProductVisibility(productId, {
      is_manually_hidden: nextManual,
      visibility_status: nextVisibility,
    });
  };

  const updateFilterLabel = (value: string) => {
    if (!selectedFilterId) {
      return;
    }
    setFilters((prev) =>
      updateFilterById(prev, selectedFilterId, (node) => ({
        ...node,
        label: value,
      }))
    );
  };

  const updateFilterDisplayLabel = (value: string) => {
    if (!selectedFilterId) {
      return;
    }
    setFilters((prev) =>
      updateFilterById(prev, selectedFilterId, (node) => ({
        ...node,
        display_label: value,
      }))
    );
  };

  const setFilterEnabled = (isEnabled: boolean) => {
    if (!selectedFilterId) {
      return;
    }
    setFilters((prev) =>
      updateFilterById(prev, selectedFilterId, (node) => ({
        ...node,
        is_enabled: isEnabled,
      }))
    );
  };

  const setFilterRestrictByGender = (restrictByGender: boolean) => {
    if (!selectedFilterId) {
      return;
    }
    setFilters((prev) =>
      setFilterRestrictByGenderById(prev, selectedFilterId, restrictByGender)
    );
  };

  const setFilterRestrictByGenderByIdExplicit = (filterId: number, restrictByGender: boolean) => {
    setFilters((prev) => setFilterRestrictByGenderById(prev, filterId, restrictByGender));
  };

  const deleteSelectedFilter = () => {
    if (!selectedFilterId) {
      return;
    }
    setFilters((prev) => normalizeMobileMenuPairs(removeFilterById(prev, selectedFilterId)));
    setCategories((prev) => prev.map((category) => ({
      ...category,
      attachments: category.attachments.filter((attachment) => !(attachment.kind === "filter" && attachment.ref_id === selectedFilterId)),
    })));
    setSelectedFilterId(null);
  };

  const createFilterNode = (parentId: number | null) => {
    const nextId = getMaxFilterId(filters) + 1;
    const newNode: AdminFilterTreeNode = {
      id: nextId,
      slug: null,
      label: DEFAULT_FILTER_LABEL,
      display_label: "",
      mobile_pair_root_id: null,
      node_kind: "filter",
      is_enabled: true,
      restrict_by_gender: true,
      product_count: 0,
      rules: {
        local_category_keywords: [],
        title_keywords: [],
        manual_product_ids: [],
        manual_products: [],
      },
      children: [],
    };
    setFilters((prev) => normalizeMobileMenuPairs(appendFilterNode(prev, parentId, newNode)));
    setSelectedFilterId(nextId);
    setSelectedCategoryId(null);
    setSelectedCustomCatalogId(null);
  };

  const createCustomCatalog = () => {
    const nextId = getMaxCustomCatalogId(customCatalogs) + 1;
    const nextCatalog: AdminCustomCatalog = {
      id: nextId,
      slug: null,
      label: DEFAULT_CUSTOM_CATALOG_LABEL,
      description: "",
      is_enabled: true,
      manual_product_ids: [],
      manual_products: [],
    };
    setCustomCatalogs((prev) => [...prev, nextCatalog]);
    setSelectedCustomCatalogId(nextId);
    setSelectedFilterId(null);
    setSelectedCategoryId(null);
  };

  const updateCustomCatalogLabel = (value: string) => {
    if (!selectedCustomCatalogId) {
      return;
    }
    setCustomCatalogs((prev) =>
      updateCustomCatalogById(prev, selectedCustomCatalogId, (catalog) => ({
        ...catalog,
        label: value,
      }))
    );
  };

  const updateCustomCatalogDescription = (value: string) => {
    if (!selectedCustomCatalogId) {
      return;
    }
    setCustomCatalogs((prev) =>
      updateCustomCatalogById(prev, selectedCustomCatalogId, (catalog) => ({
        ...catalog,
        description: value,
      }))
    );
  };

  const setCustomCatalogEnabled = (isEnabled: boolean) => {
    if (!selectedCustomCatalogId) {
      return;
    }
    setCustomCatalogs((prev) =>
      updateCustomCatalogById(prev, selectedCustomCatalogId, (catalog) => ({
        ...catalog,
        is_enabled: isEnabled,
      }))
    );
  };

  const deleteSelectedCustomCatalog = () => {
    if (!selectedCustomCatalogId) {
      return;
    }
    setCustomCatalogs((prev) => prev.filter((catalog) => catalog.id !== selectedCustomCatalogId));
    setCategories((prev) => prev.map((category) => ({
      ...category,
      attachments: category.attachments.filter((attachment) => !(attachment.kind === "custom_catalog" && attachment.ref_id === selectedCustomCatalogId)),
    })));
    setSelectedCustomCatalogId(null);
  };

  const attachFilterToCategory = (categoryId: number, filterId: number) => {
    setCategories((prev) =>
      normalizeShowcaseCategories(updateCategoryById(prev, categoryId, (category) => {
        if (category.behavior !== "gender") {
          return category;
        }
        if (category.attachments.some((attachment) => attachment.kind === "filter" && attachment.ref_id === filterId)) {
          return category;
        }
        return {
          ...category,
          attachments: [...category.attachments, buildCategoryAttachment("filter", filterId, categoryId)],
        };
      }))
    );
  };

  const attachCustomCatalogToCategory = (categoryId: number, customCatalogId: number) => {
    setCategories((prev) =>
      normalizeShowcaseCategories(updateCategoryById(prev, categoryId, (category) => {
        if (category.behavior !== "new") {
          return category;
        }
        if (category.attachments.some((attachment) => attachment.kind === "custom_catalog" && attachment.ref_id === customCatalogId)) {
          return category;
        }
        return {
          ...category,
          attachments: [...category.attachments, buildCategoryAttachment("custom_catalog", customCatalogId, categoryId)],
        };
      }))
    );
  };

  const removeCategoryAttachment = (categoryId: number, attachmentId: string) => {
    setCategories((prev) =>
      updateCategoryById(prev, categoryId, (category) => ({
        ...category,
        attachments: category.attachments.filter((attachment) => attachment.id !== attachmentId),
      }))
    );
  };

  const toggleCategoryAttachmentNodeHidden = (categoryId: number, attachmentId: string, nodeId: number) => {
    setCategories((prev) =>
      updateCategoryById(prev, categoryId, (category) => ({
        ...category,
        attachments: category.attachments.map((attachment) => {
          if (attachment.id !== attachmentId) {
            return attachment;
          }
          const isHidden = attachment.hidden_node_ids.includes(nodeId);
          return {
            ...attachment,
            hidden_node_ids: isHidden
              ? attachment.hidden_node_ids.filter((item) => item !== nodeId)
              : [...attachment.hidden_node_ids, nodeId],
          };
        }),
      }))
    );
  };

  const moveFilterNodeBefore = (draggedId: number, targetId: number) => {
    if (draggedId === targetId) {
      return;
    }
    setFilters((prev) => {
      const detached = detachFilterNode(prev, draggedId);
      if (!detached.detachedNode) {
        return prev;
      }
      if (hasFilterNode(detached.detachedNode.children, targetId)) {
        return normalizeMobileMenuPairs(prev);
      }
      return normalizeMobileMenuPairs(insertFilterNodeBefore(detached.nextNodes, targetId, detached.detachedNode));
    });
  };

  const moveFilterNodeInside = (draggedId: number, targetId: number) => {
    if (draggedId === targetId) {
      return;
    }
    setFilters((prev) => {
      const detached = detachFilterNode(prev, draggedId);
      if (!detached.detachedNode) {
        return prev;
      }
      if (hasFilterNode(detached.detachedNode.children, targetId)) {
        return normalizeMobileMenuPairs(prev);
      }
      return normalizeMobileMenuPairs(insertFilterNodeAsChild(detached.nextNodes, targetId, detached.detachedNode));
    });
  };

  const moveFilterNodeToRoot = (draggedId: number) => {
    setFilters((prev) => {
      const detached = detachFilterNode(prev, draggedId);
      if (!detached.detachedNode) {
        return prev;
      }
      return normalizeMobileMenuPairs([...detached.nextNodes, detached.detachedNode]);
    });
  };

  const setFilterMobilePairRootId = (pairRootId: number | null) => {
    if (!selectedFilterId) {
      return;
    }
    setFilters((prev) => setRootMobilePair(prev, selectedFilterId, pairRootId));
  };

  const moveCustomCatalogBefore = (draggedId: number, targetId: number) => {
    setCustomCatalogs((prev) => moveFlatNodeBefore(prev, draggedId, targetId));
  };

  const moveCustomCatalogToEnd = (draggedId: number) => {
    setCustomCatalogs((prev) => moveFlatNodeToEnd(prev, draggedId));
  };

  const loadMoreManualProducts = async (scope: "filter" | "custom_catalog", nodeId: number) => {
    const key = `${scope}:${nodeId}`;
    if (manualProductsLoadingMoreRef.current.has(key)) {
      return;
    }
    const target = scope === "filter"
      ? findFilterById(filters, nodeId)
      : findCustomCatalogById(customCatalogs, nodeId);
    if (!target) {
      return;
    }
    const loadedItems = scope === "filter"
      ? (target as AdminFilterTreeNode).rules.manual_products
      : (target as AdminCustomCatalog).manual_products;
    const totalIds = scope === "filter"
      ? (target as AdminFilterTreeNode).rules.manual_product_ids.length
      : (target as AdminCustomCatalog).manual_product_ids.length;
    if (loadedItems.length >= totalIds) {
      return;
    }
    manualProductsLoadingMoreRef.current.add(key);
    setManualProductsLoadingMore((prev) => ({ ...prev, [key]: true }));
    try {
      const page = await fetchAdminFiltersCategoriesManualProducts(
        scope,
        nodeId,
        loadedItems.length,
        MANUAL_PRODUCTS_PAGE_SIZE,
      );
      const normalizedItems = applyVisibility(page.items, hiddenProductIdSet);
      setProductLookup((prev) => mergeProductLookup(prev, normalizedItems));
      if (scope === "filter") {
        setFilters((prev) => updateFilterById(prev, nodeId, (node) => {
          if (node.children.length > 0) {
            return node;
          }
          const existingIds = new Set(node.rules.manual_products.map((item) => item.product_id));
          return {
            ...node,
            rules: {
              ...node.rules,
              manual_products: [
                ...node.rules.manual_products,
                ...normalizedItems.filter((item) => !existingIds.has(item.product_id)),
              ],
            },
          };
        }));
      } else {
        setCustomCatalogs((prev) => updateCustomCatalogById(prev, nodeId, (catalog) => {
          const existingIds = new Set(catalog.manual_products.map((item) => item.product_id));
          return {
            ...catalog,
            manual_products: [
              ...catalog.manual_products,
              ...normalizedItems.filter((item) => !existingIds.has(item.product_id)),
            ],
          };
        }));
      }
    } catch (error: unknown) {
      const message = error instanceof Error && error.message.trim()
        ? error.message
        : "Не удалось загрузить добавленные товары";
      onToast?.(message);
    } finally {
      manualProductsLoadingMoreRef.current.delete(key);
      setManualProductsLoadingMore((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const requestFilterAssignmentRebuild = async () => {
    if (filterAssignmentRebuildSubmitting || filterAssignmentRebuildStatus.state !== "idle") {
      return;
    }
    setFilterAssignmentRebuildSubmitting(true);
    setFilterAssignmentRebuildStatus((prev) => ({
      ...prev,
      state: "queued",
      rebuild_processed_products: 0,
      progress_percent: 0,
    }));
    try {
      const payload = await requestAdminFilterAssignmentRebuild();
      const nextStatus = normalizeFilterAssignmentRebuildStatus(payload.status);
      setFilterAssignmentRebuildStatus(nextStatus);
    } catch (error: unknown) {
      const message = error instanceof Error && error.message.trim()
        ? error.message
        : "Не удалось запустить пересчет фильтров";
      onToast?.(message);
    } finally {
      setFilterAssignmentRebuildSubmitting(false);
    }
  };

  return {
    loading,
    filters,
    flatFilters,
    rootMultifilterOptions,
    categories,
    customCatalogs,
    designerDirectory,
    filterAssignmentRebuildStatus,
    filterAssignmentRebuildSubmitting,
    selectedFilterId,
    setSelectedFilterId,
    selectedFilter,
    selectedCategoryId,
    setSelectedCategoryId,
    selectedCategory,
    selectedCustomCatalogId,
    setSelectedCustomCatalogId,
    selectedCustomCatalog,
    manualSearchInput,
    setManualSearchInput,
    manualSearchLoading,
    manualSearchResults,
    catalogSearchInput,
    setCatalogSearchInput,
    catalogSearchLoading,
    catalogSearchResults,
    updateFilterLabel,
    updateFilterDisplayLabel,
    setFilterMobilePairRootId,
    setFilterEnabled,
    setFilterRestrictByGender,
    setFilterRestrictByGenderById: setFilterRestrictByGenderByIdExplicit,
    deleteSelectedFilter,
    createFilterNode,
    createCustomCatalog,
    moveFilterNodeBefore,
    moveFilterNodeInside,
    moveFilterNodeToRoot,
    moveCustomCatalogBefore,
    moveCustomCatalogToEnd,
    requestFilterAssignmentRebuild,
    addKeyword,
    removeKeyword,
    addManualProduct,
    removeManualProduct,
    addCustomCatalogProduct,
    removeCustomCatalogProduct,
    loadMoreManualProducts,
    manualProductsLoadingMore,
    toggleManualProductHidden,
    updateCustomCatalogLabel,
    updateCustomCatalogDescription,
    setCustomCatalogEnabled,
    deleteSelectedCustomCatalog,
    attachFilterToCategory,
    attachCustomCatalogToCategory,
    removeCategoryAttachment,
    toggleCategoryAttachmentNodeHidden,
  };
}
