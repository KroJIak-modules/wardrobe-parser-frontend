import { withPriceRangePrefix } from "../shared/product-pricing";
import { buildHiddenProductWriteState, canSwitchAvailabilityToInStock, type ProductWriteState } from "../shared/product-state";
import type { AdminProductsTableItem } from "./admin-types";
import { deriveStatusAfterUnhide } from "./showcase-catalog-helpers";

type StatePill = {
  label: string;
  cls: string;
};

export function formatPriceSummary(price: number | null | undefined, currency: string | null | undefined, hasRange: boolean): string {
  if (price === null || price === undefined || Number.isNaN(Number(price))) {
    return "—";
  }
  const normalizedCurrency = String(currency || "").trim().toUpperCase() || "RUB";
  const rounded = normalizedCurrency === "RUB" ? Math.round(Number(price)) : Number(price);
  return withPriceRangePrefix(`${rounded} ${normalizedCurrency}`, hasRange);
}

export function visibilityPill(product: AdminProductsTableItem): StatePill {
  const hidden = String(product.visibility_status || "").trim().toLowerCase() === "hidden";
  return hidden
    ? { label: "Скрыт", cls: "status-pill status-pill--muted" }
    : { label: "Показан", cls: "status-pill status-pill--visible" };
}

export function availabilityPill(product: AdminProductsTableItem): StatePill {
  const mode = String(product.availability_mode || "").trim().toLowerCase();
  return mode === "by_order"
    ? { label: "Под заказ", cls: "status-pill status-pill--warn" }
    : { label: "В наличии", cls: "status-pill status-pill--ok" };
}

export function orderabilityPill(product: AdminProductsTableItem): StatePill {
  const status = String(product.orderability_status || "").trim().toLowerCase();
  if (status === "unavailable") {
    return { label: "Недоступен", cls: "status-pill status-pill--bad" };
  }
  if (status === "sold_out") {
    return { label: "Распродан", cls: "status-pill status-pill--warn" };
  }
  return { label: "Доступен", cls: "status-pill status-pill--ok" };
}

export function unavailableReasonRu(reason: string | null | undefined): string | null {
  const normalized = String(reason || "").trim().toLowerCase();
  if (!normalized) {
    return "Причина недоступности не указана";
  }
  if (normalized === "missing_weight") {
    return "Не указан вес товара";
  }
  if (normalized === "missing_images") {
    return "У товара нет ни одной фотографии";
  }
  if (normalized === "missing_source_price") {
    return "У товара не указана цена";
  }
  if (normalized === "missing_final_price") {
    return "Не удалось рассчитать итоговую цену";
  }
  if (normalized === "missing_currency") {
    return "Не указана валюта товара";
  }
  if (normalized === "unsupported_currency") {
    return "У товара указана неподдерживаемая валюта";
  }
  if (normalized === "invalid_fx_settings") {
    return "Не настроен курс валют для расчета цены";
  }
  if (normalized === "source_removed") {
    return "Товар больше не найден в источнике";
  }
  if (normalized === "missing_variants") {
    return "У товара нет доступных вариантов";
  }
  if (normalized === "product_not_found") {
    return "Товар не найден";
  }
  if (normalized === "dedup_combined_source") {
    return "Товар отключен после объединения дубликатов";
  }
  if (normalized === "dedup_hidden_by_keep") {
    return "Товар отключен решением оставить другой дубль";
  }
  return `Техническая причина: ${normalized}`;
}

export function pricingReasonRu(reason: string | null | undefined): string | null {
  const normalized = String(reason || "").trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  if (normalized === "missing_source_price") {
    return "У источника нет цены";
  }
  if (normalized === "missing_weight") {
    return "Не хватает веса для расчета";
  }
  if (normalized === "missing_supplier") {
    return "У источника не назначен поставщик";
  }
  if (normalized === "missing_tariff") {
    return "У поставщика нет тарифов доставки";
  }
  if (normalized === "unsupported_currency") {
    return "Валюта источника не поддерживается";
  }
  if (normalized === "invalid_fx_settings") {
    return "Некорректные валютные настройки";
  }
  if (normalized.startsWith("pricing_error:")) {
    return "Внутренняя ошибка расчета цены";
  }
  return `Техническая причина: ${normalized}`;
}

export function getVisibilityToggleState(product: AdminProductsTableItem): ProductWriteState {
  const hidden = String(product.visibility_status || "").trim().toLowerCase() === "hidden";
  return hidden
    ? deriveStatusAfterUnhide((product as { variants?: unknown }).variants, product)
    : buildHiddenProductWriteState(product);
}

export function getAvailabilityToggleState(product: AdminProductsTableItem): ProductWriteState | null {
  const hidden = String(product.visibility_status || "").trim().toLowerCase() === "hidden";
  const byOrder = String(product.availability_mode || "").trim().toLowerCase() === "by_order";
  const orderabilityStatus = String(product.orderability_status || "").trim().toLowerCase();
  if (byOrder && !canSwitchAvailabilityToInStock(orderabilityStatus)) return null;
  return { visibility_status: hidden ? "hidden" : "visible", availability_mode: byOrder ? "in_stock" : "by_order" };
}
