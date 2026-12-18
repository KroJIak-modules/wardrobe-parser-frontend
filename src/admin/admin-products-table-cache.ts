import type { AdminProductsTableItem } from "./admin-types";

export type AdminProductsTableCacheEntry = {
  items: AdminProductsTableItem[];
  total: number;
  overallTotal: number;
  offset: number;
  hasMore: boolean;
};

const entries = new Map<string, AdminProductsTableCacheEntry>();

export function readAdminProductsTableCache(href: string): AdminProductsTableCacheEntry | null {
  return entries.get(href) ?? null;
}

export function saveAdminProductsTableCache(href: string, entry: AdminProductsTableCacheEntry): void {
  entries.set(href, entry);
}

export type AdminProductCacheStatus = {
  id: number;
  visibility_status?: string | null;
  availability_mode?: string | null;
  orderability_status?: string | null;
  status_reason?: string | null;
  lifecycle_status?: string | null;
};

/**
 * Обновляет статус товара во всех сохранённых списках.
 *
 * Список товаров восстанавливается из модульного кеша при возврате со
 * страницы товара и молча обновляет только первую страницу. Поэтому
 * изменение статуса на странице товара должно сразу попадать в кеш, иначе
 * на возврате (особенно для строк дальше первой страницы) остаётся старый
 * статус «Показан» / «Скрыт».
 */
export function patchAdminProductsTableCacheProduct(product: AdminProductCacheStatus): void {
  const productId = Number(product.id);
  if (!Number.isFinite(productId) || productId <= 0) {
    return;
  }
  const patch = {
    visibility_status: product.visibility_status ?? null,
    availability_mode: product.availability_mode ?? null,
    orderability_status: product.orderability_status ?? null,
    status_reason: product.status_reason ?? null,
    lifecycle_status: product.lifecycle_status ?? null,
  };
  for (const [href, entry] of entries.entries()) {
    let changed = false;
    const items = entry.items.map((item) => {
      if (item.id !== productId) {
        return item;
      }
      changed = true;
      return { ...item, ...patch };
    });
    if (changed) {
      entries.set(href, { ...entry, items });
    }
  }
}
