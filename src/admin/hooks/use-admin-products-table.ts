import { startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { API_BASE, authFetch } from "../auth-fetch";
import { PAGE_SIZE } from "../admin-constants";
import { buildProductsApiQuery, type ProductsQueryState } from "../products-query";
import type { AdminFilterFacetOption, AdminProductsTableItem } from "../admin-types";
import { useDebouncedValue } from "../../shared/hooks/use-debounced-value";
import { normalizeServiceProduct } from "../../shared/live-product-normalizer";
import type { ProductWriteState } from "../../shared/product-state";
import { ProductStatusQueue, type ProductStatusAction } from "../product-status-queue";
import { readAdminProductsTableCache, saveAdminProductsTableCache } from "../admin-products-table-cache";
import {
  markAdminProductsReturnStateRestored,
  readAdminProductsRestoreTarget,
  readAdminProductsReturnState,
  resolveAdminProductsRestoreScrollTop,
  type AdminProductsRestoreTarget,
} from "../admin-products-return-state";
import { markAdminProductAgainViewed, markAdminProductViewed, markAllAdminProductsViewed } from "../admin-product-views-api";
import {
  forgetLocallyViewedProductIds,
  readLocallyViewedProductIds,
  rememberLocallyViewedProductIds,
} from "../admin-product-views-local";

type ProductsTablePayload = {
  items: Record<string, unknown>[];
  total: number;
  offset?: number;
};

type ProductsTableFacetsPayload = {
  sources?: AdminFilterFacetOption[];
  designers?: AdminFilterFacetOption[];
  catalogs?: AdminFilterFacetOption[];
  sections?: AdminFilterFacetOption[];
  genders?: AdminFilterFacetOption[];
  total?: number;
  overall_total?: number;
};

function mapAdminTableItem(raw: Record<string, unknown>, locallyViewedIds?: Set<number>): AdminProductsTableItem {
  const normalized = normalizeServiceProduct(raw as never);
  const internalCategoryNames = Array.isArray(raw.internal_category_names)
    ? raw.internal_category_names.map((item) => String(item))
    : [];
  const sourceTags = Array.isArray(raw.source_tags)
    ? raw.source_tags.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
  return {
    id: normalized.id,
    created_at: normalized.created_at,
    source_id: normalized.source_id,
    source_sort_priority: normalized.source_sort_priority ?? null,
    source_name: String(raw.source_name || normalized.source_name || "").trim() || null,
    title: normalized.title,
    gender:
      normalized.gender === "female" || normalized.gender === "male" || normalized.gender === "unisex"
        ? normalized.gender
        : null,
    designer_name: normalized.designer_name ?? null,
    source_designer_name: normalized.source_designer_name ?? normalized.display_designer_name ?? null,
    display_designer_name: normalized.display_designer_name ?? normalized.designer_name ?? normalized.source_designer_name ?? null,
    url: normalized.url,
    source_category_name: String(raw.source_category_name || normalized.source_category_name || "").trim() || null,
    source_tags: sourceTags,
    visibility_status: normalized.visibility_status ?? null,
    availability_mode: normalized.availability_mode ?? null,
    orderability_status: normalized.orderability_status ?? null,
    status_reason: String(raw.status_reason || "").trim() || null,
    lifecycle_status: normalized.lifecycle_status ?? null,
    image_count: normalized.image_count,
    image_urls: normalized.image_urls,
    image_ids: Array.isArray(normalized.image_ids) ? normalized.image_ids : [],
    price_summary: normalized.price_summary ?? null,
    pricing_reason: String(raw.pricing_reason || normalized.pricing_reason || "").trim() || null,
    pricing_manual_required:
      typeof raw.pricing_manual_required === "boolean" ? raw.pricing_manual_required : normalized.pricing_manual_required ?? null,
    internal_category_name: String(raw.internal_category_name || internalCategoryNames[0] || "").trim() || null,
    internal_category_names: internalCategoryNames,
    is_new: Boolean(raw.is_new) && !(locallyViewedIds?.has(normalized.id) ?? false),
    is_again: Boolean(raw.is_again),
  };
}

type UseAdminProductsTableParams = {
  tab: string;
  latestJobStatus?: string | null;
  query: ProductsQueryState;
  pushToast: (message: string) => void;
};

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const payload = await response.json();
    if (payload && typeof payload.detail === "string" && payload.detail.trim()) {
      return payload.detail.trim();
    }
  } catch {
    // Ignore invalid error payloads and keep fallback.
  }
  return fallback;
}

function matchesAdminTableMutationFilters(item: AdminProductsTableItem, query: ProductsQueryState): boolean {
  const visibilityStatus = String(item.visibility_status || "").trim().toLowerCase();
  const availabilityMode = String(item.availability_mode || "").trim().toLowerCase();
  if (query.visibilityStatus && visibilityStatus !== String(query.visibilityStatus).trim().toLowerCase()) {
    return false;
  }
  if (query.availabilityMode && availabilityMode !== String(query.availabilityMode).trim().toLowerCase()) {
    return false;
  }
  return true;
}

type ReturnedProductsSnapshot = {
  items: AdminProductsTableItem[];
  total: number;
  overallTotal: number;
  offset: number;
  hasMore: boolean;
};

/**
 * Строки возврата из кеша.
 *
 * Кеш живёт в модуле, поэтому переход на страницу товара его не стирает.
 * Читать его нужно при первом рендере, а не в эффекте: иначе список
 * появится пустым, страница покажет верх, и только потом прыгнет вниз.
 */
function readReturnedProductsSnapshot(tab: string, href: string): ReturnedProductsSnapshot | null {
  if (tab !== "products") {
    return null;
  }
  const returnState = readAdminProductsReturnState();
  if (!returnState?.pending || returnState.href !== href) {
    return null;
  }
  const cached = readAdminProductsTableCache(href);
  if (!cached) {
    return null;
  }
  const locallyViewedIds = readLocallyViewedProductIds();
  return {
    items: cached.items.map((item) => (
      item.is_new && locallyViewedIds.has(item.id) ? { ...item, is_new: false } : item
    )),
    total: cached.total,
    overallTotal: cached.overallTotal,
    offset: cached.offset,
    hasMore: cached.hasMore,
  };
}

/**
 * Обновляет уже загруженные строки свежими данными, не сокращая список.
 *
 * При возврате список восстановлен из кеша и содержит больше страниц, чем
 * пришлёт сервер. Если заменить его целиком, страница станет короче и
 * сохранённая позиция прокрутки уедет.
 */
function mergeRefreshedItems(
  previous: AdminProductsTableItem[],
  refreshed: AdminProductsTableItem[],
): AdminProductsTableItem[] {
  const refreshedById = new Map(refreshed.map((item) => [item.id, item]));
  let hasUpdates = false;
  const merged = previous.map((item) => {
    const fresh = refreshedById.get(item.id);
    if (!fresh) {
      return item;
    }
    hasUpdates = true;
    return fresh;
  });
  return hasUpdates ? merged : previous;
}

export function useAdminProductsTable(params: UseAdminProductsTableParams) {
  const { tab, latestJobStatus, query, pushToast } = params;
  const location = useLocation();
  const debouncedQuery = useDebouncedValue(query, 220);
  const currentHref = `${location.pathname}${location.search}`;
  // Ссылка на актуальный адрес: колбэки перезагрузки не должны зависеть от
  // того адреса, под который их создали.
  const currentHrefRef = useRef(currentHref);
  currentHrefRef.current = currentHref;

  // Кеш возврата и цель восстановления читаются синхронно, до первой
  // отрисовки. Если ждать эффекта, браузер успевает показать верх страницы,
  // а список потом прыгает вниз.
  const [returnedSnapshot] = useState<ReturnedProductsSnapshot | null>(
    () => readReturnedProductsSnapshot(tab, currentHref),
  );
  const [restoreTarget] = useState<AdminProductsRestoreTarget | null>(
    () => (tab === "products" ? readAdminProductsRestoreTarget(currentHref) : null),
  );

  const [productsSentinel, setProductsSentinel] = useState<HTMLDivElement | null>(null);
  // A callback ref makes the observer follow the sentinel when a loading
  // skeleton or view switch replaces the DOM node.
  const productsSentinelRef = useCallback((node: HTMLDivElement | null) => {
    setProductsSentinel(node);
  }, []);
  const [tableProducts, setTableProducts] = useState<AdminProductsTableItem[]>(
    () => returnedSnapshot?.items ?? [],
  );
  const [tableTotal, setTableTotal] = useState<number>(() => returnedSnapshot?.total ?? 0);
  const [tableOverallTotal, setTableOverallTotal] = useState<number>(() => returnedSnapshot?.overallTotal ?? 0);
  const [tableHasMore, setTableHasMore] = useState<boolean>(() => returnedSnapshot?.hasMore ?? false);
  const [tableOffset, setTableOffset] = useState<number>(() => returnedSnapshot?.offset ?? 0);
  const [tableLoading, setTableLoading] = useState<boolean>(() => !returnedSnapshot);
  const [tableLoadingMore, setTableLoadingMore] = useState<boolean>(false);
  const [tableLoadedOnce, setTableLoadedOnce] = useState<boolean>(() => Boolean(returnedSnapshot));
  const [deletingProductId, setDeletingProductId] = useState<number | null>(null);
  // Kept for existing consumers; status controls must remain clickable during writes.
  const statusUpdatingProductId = null;
  const [markAllViewedPending, setMarkAllViewedPending] = useState<boolean>(false);
  const [productSources, setProductSources] = useState<AdminFilterFacetOption[]>([]);
  const [productDesigners, setProductDesigners] = useState<AdminFilterFacetOption[]>([]);
  const [productCatalogs, setProductCatalogs] = useState<AdminFilterFacetOption[]>([]);
  const [productSections, setProductSections] = useState<AdminFilterFacetOption[]>([]);
  const [productGenders, setProductGenders] = useState<AdminFilterFacetOption[]>([]);
  const requestSeqRef = useRef(0);
  const facetsRequestSeqRef = useRef(0);
  const tableOffsetRef = useRef<number>(returnedSnapshot?.offset ?? 0);
  const loadMoreInFlightRef = useRef(false);
  const fullReloadInFlightRef = useRef(false);
  const backgroundReloadInFlightRef = useRef(false);
  const previousJobStatusRef = useRef<string | null>(latestJobStatus ?? null);
  const restoreRequestInFlightRef = useRef(false);
  // Позиция возврата: цель восстановления и отметка, что она уже применена.
  const restoreTargetRef = useRef<AdminProductsRestoreTarget | null>(restoreTarget);
  const restoreAppliedRef = useRef(false);
  // Сессия возврата: список восстановлен из кеша, и тихая перезагрузка
  // не должна сокращать его, пока сервер не подтвердил первую страницу.
  const returnSessionRef = useRef<boolean>(Boolean(returnedSnapshot));
  // Адрес, для которого строки уже восстановлены синхронно.
  const restoredHrefRef = useRef<string | null>(returnedSnapshot ? currentHref : null);
  const cachedReturnState = useRef(false);
  const tableProductsRef = useRef(tableProducts);
  tableProductsRef.current = tableProducts;
  const statusQueueRef = useRef<ProductStatusQueue | null>(null);

  useEffect(() => {
    if (tab !== "products") {
      return;
    }
    const href = `${location.pathname}${location.search}`;
    const returnState = readAdminProductsReturnState();
    const cached = returnState?.pending && returnState.href === href
      ? readAdminProductsTableCache(href)
      : null;
    if (!cached) {
      return;
    }
    cachedReturnState.current = true;
    if (restoredHrefRef.current === href) {
      // Строки уже восстановлены при первом рендере: перекладывать их заново
      // незачем, достаточно тихого обновления от сервера.
      return;
    }
    restoredHrefRef.current = href;
    tableOffsetRef.current = cached.offset;
    const locallyViewedIds = readLocallyViewedProductIds();
    setTableProducts(cached.items.map((item) => (
      item.is_new && locallyViewedIds.has(item.id) ? { ...item, is_new: false } : item
    )));
    setTableTotal(cached.total);
    setTableOverallTotal(cached.overallTotal);
    setTableOffset(cached.offset);
    setTableHasMore(cached.hasMore);
    setTableLoadedOnce(true);
    // The cache already holds rows to show, so the view must not stay in the
    // skeleton state while the background refresh runs.
    setTableLoading(false);
  }, [location.pathname, location.search, tab]);

  const loadMoreTableProducts = useCallback(async () => {
    if (!tableHasMore || loadMoreInFlightRef.current || fullReloadInFlightRef.current) {
      return;
    }
    loadMoreInFlightRef.current = true;
    const offset = tableOffsetRef.current;
    const requestSeq = requestSeqRef.current;
    const statusSnapshot = statusQueueRef.current?.snapshot() ?? 0;
    try {
      setTableLoadingMore(true);
      const queryParams = buildProductsApiQuery(debouncedQuery, { includeLimit: true, limit: PAGE_SIZE });
      queryParams.set("offset", String(offset));
      const response = await authFetch(`${API_BASE}/admin/products/table?${queryParams.toString()}`);
      if (!response.ok) {
        throw new Error(`Products table API error: ${response.status}`);
      }
      const payload = (await response.json()) as ProductsTablePayload;
      if (requestSeq !== requestSeqRef.current) {
        return;
      }
      const locallyViewedIds = readLocallyViewedProductIds();
      const nextItems = (payload.items || []).map((item) => {
        const mapped = mapAdminTableItem(item, locallyViewedIds);
        return statusQueueRef.current?.overlay(mapped, statusSnapshot) ?? mapped;
      });
      setTableProducts((previous) => {
        const known = new Set(previous.map((item) => item.id));
        return [...previous, ...nextItems.filter((item) => !known.has(item.id))];
      });
      setTableTotal(payload.total || 0);
      const nextOffset = offset + nextItems.length;
      tableOffsetRef.current = nextOffset;
      setTableOffset(nextOffset);
      setTableHasMore(nextOffset < Number(payload.total || 0));
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Ошибка догрузки");
    } finally {
      loadMoreInFlightRef.current = false;
      setTableLoadingMore(false);
    }
  }, [tableHasMore, debouncedQuery, pushToast]);

  const reloadTableProducts = useCallback(async (options?: { signal?: AbortSignal; silent?: boolean }) => {
    const signal = options?.signal;
    const silent = options?.silent === true;
    const requestSeq = ++requestSeqRef.current;
    const statusSnapshot = statusQueueRef.current?.snapshot() ?? 0;
    if (!silent) {
      setTableLoading(true);
    }
    try {
      const productsQuery = buildProductsApiQuery(debouncedQuery, { includeLimit: true, limit: PAGE_SIZE });
      const productsResponse = await authFetch(`${API_BASE}/admin/products/table?${productsQuery.toString()}`, { signal });
      if (!productsResponse.ok) {
        throw new Error(`Products table API error: ${productsResponse.status}`);
      }
      const payload = (await productsResponse.json()) as ProductsTablePayload;
      if (requestSeq !== requestSeqRef.current) {
        return null;
      }
      const locallyViewedIds = readLocallyViewedProductIds();
      const items = (payload.items || []).map((item) => {
        const mapped = mapAdminTableItem(item, locallyViewedIds);
        return statusQueueRef.current?.overlay(mapped, statusSnapshot) ?? mapped;
      });
      setTableTotal(payload.total || 0);
      setTableOverallTotal(payload.total || 0);
      // Во время сессии возврата список восстановлен из кеша и длиннее, чем
      // ответ сервера. Заменять его целиком нельзя: страница станет короче
      // и сохранённая позиция прокрутки уедет.
      const returnState = readAdminProductsReturnState();
      const returningToList = returnSessionRef.current
        || Boolean(returnState?.pending && returnState.href === currentHrefRef.current);
      setTableProducts((previous) => {
        if (returningToList && previous.length > items.length) {
          return mergeRefreshedItems(previous, items);
        }
        return items;
      });
      const loadedCount = items.length;
      if (!(returningToList && tableOffsetRef.current > loadedCount)) {
        tableOffsetRef.current = loadedCount;
        setTableOffset(loadedCount);
        setTableHasMore(loadedCount < Number(payload.total || 0));
      }
      setTableLoadedOnce(true);
      return payload;
    } finally {
      if (!silent && requestSeq === requestSeqRef.current) {
        setTableLoading(false);
      }
    }
  }, [debouncedQuery]);

  const reloadTableFacets = useCallback(async (signal?: AbortSignal) => {
    const requestSeq = ++facetsRequestSeqRef.current;
    const facetsQuery = buildProductsApiQuery(debouncedQuery, { includeLimit: false });
    const facetsResponse = await authFetch(`${API_BASE}/admin/products/table/facets?${facetsQuery.toString()}`, { signal });
    if (requestSeq !== facetsRequestSeqRef.current) {
      return null;
    }
    if (!facetsResponse.ok) {
      throw new Error(`Products facets API error: ${facetsResponse.status}`);
    }
    const facetsPayload = (await facetsResponse.json()) as ProductsTableFacetsPayload;
    if (requestSeq !== facetsRequestSeqRef.current) {
      return null;
    }
    startTransition(() => {
      setTableTotal(facetsPayload.total || 0);
      setTableOverallTotal(facetsPayload.overall_total || 0);
      setProductSources(facetsPayload.sources || []);
      setProductDesigners(facetsPayload.designers || []);
      setProductCatalogs(facetsPayload.catalogs || []);
      setProductSections(facetsPayload.sections || []);
      setProductGenders(facetsPayload.genders || []);
    });
    return facetsPayload;
  }, [debouncedQuery]);

  const reloadTableData = useCallback(async (signal?: AbortSignal) => {
    fullReloadInFlightRef.current = true;
    try {
      // Table rows and filter facets are independent, fetch them concurrently.
      const [productsPayload, facetsPayload] = await Promise.all([
        reloadTableProducts({ signal }),
        reloadTableFacets(signal),
      ]);
      if (productsPayload === null || facetsPayload === null) {
        return;
      }
      startTransition(() => {
        setTableTotal(facetsPayload.total || productsPayload.total || 0);
        setTableOverallTotal(facetsPayload.overall_total || productsPayload.total || 0);
      });
    } finally {
      fullReloadInFlightRef.current = false;
    }
  }, [reloadTableFacets, reloadTableProducts]);

  useEffect(() => {
    if (tab !== "products") {
      return;
    }
    if (cachedReturnState.current) {
      cachedReturnState.current = false;
      void reloadTableFacets().catch((error) => {
        pushToast(error instanceof Error ? error.message : "Ошибка обновления фильтров товаров");
      });
      // Кеш списка устарел: обновляем цены и фильтры молча, не показывая
      // скелетон и не сбрасывая позицию прокрутки.
      void reloadTableProducts({ silent: true })
        .catch((error) => {
          pushToast(error instanceof Error ? error.message : "Ошибка обновления таблицы товаров");
        })
        .finally(() => {
          // Сервер подтвердил первую страницу: сессия возврата закончена,
          // и список можно обновлять как обычно.
          returnSessionRef.current = false;
        });
      return;
    }

    let aborted = false;
    const controller = new AbortController();

    const run = async () => {
      try {
        if (aborted) {
          return;
        }
        await reloadTableData(controller.signal);
      } catch (error) {
        if ((error as Error).name === "AbortError") {
          return;
        }
        if (!aborted) {
          pushToast(error instanceof Error ? error.message : "Ошибка загрузки таблицы товаров");
        }
      }
    };

    void run();

    return () => {
      aborted = true;
      controller.abort();
    };
  }, [tab, reloadTableData, pushToast]);

  useEffect(() => {
    if (tab !== "products") {
      return;
    }
    if (!latestJobStatus || !["queued", "running"].includes(latestJobStatus)) {
      return;
    }
    const runBackgroundReload = async () => {
      if (backgroundReloadInFlightRef.current || fullReloadInFlightRef.current) {
        return;
      }
      backgroundReloadInFlightRef.current = true;
      try {
        await reloadTableProducts({ silent: true });
      } catch (error) {
        pushToast(error instanceof Error ? error.message : "Ошибка обновления таблицы товаров");
      } finally {
        backgroundReloadInFlightRef.current = false;
      }
    };
    const timer = window.setInterval(() => {
      void runBackgroundReload();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [tab, latestJobStatus, pushToast, reloadTableProducts]);

  useEffect(() => {
    const previousStatus = previousJobStatusRef.current;
    previousJobStatusRef.current = latestJobStatus ?? null;
    if (tab !== "products") {
      return;
    }
    const wasActive = !!previousStatus && ["queued", "running"].includes(previousStatus);
    const isActive = !!latestJobStatus && ["queued", "running"].includes(latestJobStatus);
    if (!wasActive || isActive) {
      return;
    }
    void reloadTableData().catch((error) => {
      pushToast(error instanceof Error ? error.message : "Ошибка загрузки таблицы товаров");
    });
  }, [tab, latestJobStatus, pushToast, reloadTableData]);

  useEffect(() => {
    if (tab !== "products") {
      return;
    }
    if (!productsSentinel || tableLoading) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) {
          return;
        }
        if (!tableHasMore || tableLoadingMore) {
          return;
        }
        void loadMoreTableProducts();
      },
      { rootMargin: "600px 0px" }
    );

    observer.observe(productsSentinel);
    return () => observer.disconnect();
  }, [tab, productsSentinel, tableLoading, tableHasMore, tableLoadingMore, loadMoreTableProducts]);

  // Позиция возврата из карточки товара ставится до первой отрисовки.
  // useLayoutEffect, а не useEffect: иначе браузер успевает показать верх
  // страницы, и список потом прыгает вниз.
  useLayoutEffect(() => {
    if (tab !== "products") {
      return;
    }
    const target = restoreTargetRef.current;
    if (!target || tableLoading || tableLoadingMore) {
      return;
    }
    const viewportBottom = target.scrollY + window.innerHeight;
    const pageHeight = document.documentElement.scrollHeight;
    const needsMoreRows = tableProducts.length < target.loadedCount;
    const needsMoreHeight = pageHeight + 24 < viewportBottom;
    if ((needsMoreRows || needsMoreHeight) && tableHasMore) {
      if (!restoreRequestInFlightRef.current) {
        restoreRequestInFlightRef.current = true;
        void loadMoreTableProducts().finally(() => {
          restoreRequestInFlightRef.current = false;
        });
      }
      return;
    }
    const maxScrollTop = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const desired = resolveAdminProductsRestoreScrollTop(target.anchor ?? null, target.scrollY);
    window.scrollTo({ top: Math.min(desired, maxScrollTop), left: 0, behavior: "auto" });
    restoreTargetRef.current = null;
    restoreAppliedRef.current = true;
  }, [
    tab,
    tableLoading,
    tableLoadingMore,
    tableHasMore,
    tableProducts.length,
    loadMoreTableProducts,
  ]);

  // Отметку о восстановлении снимаем после отрисовки. Пока она стоит, список
  // владеет позицией страницы: чужие обработчики прокрутки ему не мешают.
  useEffect(() => {
    if (!restoreAppliedRef.current) {
      return;
    }
    restoreAppliedRef.current = false;
    markAdminProductsReturnStateRestored();
  });
  const deleteTableProduct = useCallback(async (productId: number) => {
    const normalizedProductId = Number(productId);
    if (!Number.isFinite(normalizedProductId) || normalizedProductId <= 0) {
      pushToast("Некорректный ID товара");
      return false;
    }
    setDeletingProductId(normalizedProductId);
    try {
      const response = await authFetch(`${API_BASE}/products/manual/${normalizedProductId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error(await readErrorMessage(response, "Не удалось удалить товар"));
      }
      startTransition(() => {
        setTableProducts((previous) => previous.filter((item) => item.id !== normalizedProductId));
        setTableTotal((previous) => Math.max(0, previous - 1));
        setTableOverallTotal((previous) => Math.max(0, previous - 1));
        setTableOffset((previous) => {
          const nextOffset = Math.max(0, previous - 1);
          tableOffsetRef.current = nextOffset;
          return nextOffset;
        });
      });
      void reloadTableFacets().catch((error) => {
        pushToast(error instanceof Error ? error.message : "Ошибка обновления фильтров товаров");
      });
      pushToast("Товар удален");
      return true;
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Не удалось удалить товар");
      return false;
    } finally {
      setDeletingProductId((current) => (current === normalizedProductId ? null : current));
    }
  }, [pushToast, reloadTableFacets]);

  const statusCallbacksRef = useRef({ debouncedQuery, pushToast, reloadTableFacets });
  statusCallbacksRef.current = { debouncedQuery, pushToast, reloadTableFacets };
  if (!statusQueueRef.current) {
    statusQueueRef.current = new ProductStatusQueue({
      write: async (id, state) => {
        const response = await authFetch(`${API_BASE}/products/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(state),
        });
        if (!response.ok) throw new Error(await readErrorMessage(response, "Не удалось обновить состояние товара"));
        return mapAdminTableItem((await response.json()) as Record<string, unknown>);
      },
      render: (nextItem, settled) => {
        const matchesFilters = matchesAdminTableMutationFilters(nextItem, statusCallbacksRef.current.debouncedQuery);
        const update = (previous: AdminProductsTableItem[]) => previous.map((item) => (
          item.id === nextItem.id ? { ...nextItem, is_new: item.is_new, is_again: item.is_again } : item
        ));
        // Keep the imperative snapshot current even before React commits a render.
        tableProductsRef.current = update(tableProductsRef.current);
        setTableProducts((previous) => {
          const updated = update(previous);
          return settled && !matchesFilters ? updated.filter((item) => item.id !== nextItem.id) : updated;
        });
        if (settled) {
          if (!matchesFilters) {
            tableProductsRef.current = tableProductsRef.current.filter((item) => item.id !== nextItem.id);
            setTableOffset((previous) => {
              const offset = Math.max(0, previous - 1);
              tableOffsetRef.current = offset;
              return offset;
            });
          }
          void statusCallbacksRef.current.reloadTableFacets().catch((error) => {
            statusCallbacksRef.current.pushToast(error instanceof Error ? error.message : "Ошибка обновления фильтров товаров");
          });
        }
      },
      error: (error) => statusCallbacksRef.current.pushToast(error instanceof Error ? error.message : "Не удалось обновить состояние товара"),
    });
  }

  const updateTableProductStatus = useCallback(async (productId: number, action: ProductStatusAction) => {
    const normalizedProductId = Number(productId);
    if (!Number.isFinite(normalizedProductId) || normalizedProductId <= 0) {
      pushToast("Некорректный ID товара");
      return false;
    }
    const item = tableProductsRef.current.find((product) => product.id === normalizedProductId);
    if (!item) return false;
    return statusQueueRef.current!.enqueue(item, action);
  }, [pushToast]);

  const markTableProductViewed = useCallback(async (productId: number) => {
    const normalizedProductId = Number(productId);
    if (!Number.isFinite(normalizedProductId) || normalizedProductId <= 0) {
      return;
    }
    if (!tableProducts.some((item) => item.id === normalizedProductId && item.is_new)) {
      return;
    }
    rememberLocallyViewedProductIds([normalizedProductId]);
    startTransition(() => {
      setTableProducts((previous) => previous.map((item) => (
        item.id === normalizedProductId ? { ...item, is_new: false } : item
      )));
    });
    try {
      const ok = await markAdminProductViewed(normalizedProductId);
      if (!ok) {
        throw new Error("Не удалось отметить товар просмотренным");
      }
      if (debouncedQuery.newOnly && !tableProducts.find((item) => item.id === normalizedProductId)?.is_again) {
        // In "only new" mode the viewed row no longer matches the filter.
        startTransition(() => {
          setTableProducts((previous) => previous.filter((item) => item.id !== normalizedProductId));
          setTableTotal((previous) => Math.max(0, previous - 1));
          setTableOverallTotal((previous) => Math.max(0, previous - 1));
          setTableOffset((previous) => {
            const nextOffset = Math.max(0, previous - 1);
            tableOffsetRef.current = nextOffset;
            return nextOffset;
          });
        });
        void reloadTableFacets().catch((error) => {
          pushToast(error instanceof Error ? error.message : "Ошибка обновления фильтров товаров");
        });
      }
    } catch (error) {
      forgetLocallyViewedProductIds([normalizedProductId]);
      startTransition(() => {
        setTableProducts((previous) => previous.map((item) => (
          item.id === normalizedProductId
            ? { ...item, is_new: true }
            : item
        )));
      });
      pushToast(error instanceof Error ? error.message : "Не удалось отметить товар просмотренным");
    }
  }, [tableProducts, debouncedQuery, reloadTableFacets, pushToast]);

  const markAllTableProductsViewed = useCallback(async () => {
    if (markAllViewedPending) {
      return;
    }
    setMarkAllViewedPending(true);
    try {
      const marked = await markAllAdminProductsViewed(debouncedQuery);
      startTransition(() => {
        if (debouncedQuery.newOnly) {
          // Every matching product is now viewed, none fits the filter anymore.
          setTableProducts([]);
          setTableTotal(0);
          setTableHasMore(false);
          tableOffsetRef.current = 0;
          setTableOffset(0);
        } else {
          // Подтверждение просмотра снимает и бейдж AGAIN: появление товара
          // тоже считается просмотренным.
          setTableProducts((previous) => previous.map((item) => (
            item.is_new || item.is_again ? { ...item, is_new: false, is_again: false } : item
          )));
        }
      });
      if (debouncedQuery.newOnly) {
        void reloadTableFacets().catch((error) => {
          pushToast(error instanceof Error ? error.message : "Ошибка обновления фильтров товаров");
        });
      }
      pushToast(marked > 0 ? `Отмечено просмотренным: ${marked}` : "Все товары уже просмотрены");
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Не удалось отметить товары просмотренными");
    } finally {
      setMarkAllViewedPending(false);
    }
  }, [markAllViewedPending, debouncedQuery, reloadTableFacets, pushToast]);

  const markTableProductAgainViewed = useCallback(async (productId: number) => {
    const normalizedProductId = Number(productId);
    if (!Number.isFinite(normalizedProductId) || normalizedProductId <= 0) {
      return;
    }
    if (!tableProducts.some((item) => item.id === normalizedProductId && item.is_again)) {
      return;
    }
    startTransition(() => {
      setTableProducts((previous) => previous.map((item) => (
        item.id === normalizedProductId ? { ...item, is_again: false } : item
      )));
    });
    try {
      if (!await markAdminProductAgainViewed(normalizedProductId)) {
        throw new Error("Не удалось отметить AGAIN просмотренным");
      }
      if (debouncedQuery.newOnly && !tableProducts.find((item) => item.id === normalizedProductId)?.is_new) {
        await reloadTableData();
      }
    } catch (error) {
      startTransition(() => {
        setTableProducts((previous) => previous.map((item) => (
          item.id === normalizedProductId ? { ...item, is_again: true } : item
        )));
      });
      pushToast(error instanceof Error ? error.message : "Не удалось отметить AGAIN просмотренным");
    }
  }, [tableProducts, pushToast, debouncedQuery.newOnly, reloadTableData]);

  useEffect(() => {
    if (tab !== "products" || tableProducts.length === 0) {
      return;
    }
    saveAdminProductsTableCache(`${location.pathname}${location.search}`, {
      items: tableProducts,
      total: tableTotal,
      overallTotal: tableOverallTotal,
      offset: tableOffset,
      hasMore: tableHasMore,
    });
  }, [location.pathname, location.search, tab, tableHasMore, tableOffset, tableOverallTotal, tableProducts, tableTotal]);

  const refreshProductsTable = useCallback(async () => {
    if (tab !== "products") {
      return;
    }
    try {
      await reloadTableData();
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Ошибка загрузки таблицы товаров");
    }
  }, [tab, reloadTableData, pushToast]);

  return {
    productsSentinelRef,
    tableProducts,
    tableTotal,
    tableOverallTotal,
    tableLoading,
    initialTableLoading: tableLoading && !tableLoadedOnce,
    tableLoadingMore,
    productSources,
    productDesigners,
    productCatalogs,
    productSections,
    productGenders,
    deletingProductId,
    statusUpdatingProductId,
    markAllViewedPending,
    markAllTableProductsViewed,
    deleteTableProduct,
    updateTableProductStatus,
    markTableProductViewed,
    markTableProductAgainViewed,
    refreshProductsTable,
  };
}
