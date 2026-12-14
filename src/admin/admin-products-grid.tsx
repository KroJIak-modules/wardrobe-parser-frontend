import { useCallback, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Globe } from "lucide-react";
import { EmptyState } from "../shared/empty-state";
import { toExternalHttpUrl } from "../shared/external-links";
import { ImageWithFallback } from "../shared/image-with-fallback";
import { getProductPrimaryImageUrl } from "../shared/product-image";
import { getProductPriceSummary } from "../shared/product-pricing";
import { getProductSourceLabel } from "../shared/product-source-label";
import { canSwitchAvailabilityToInStock, getAvailabilityModeLockedReason } from "../shared/product-state";
import { publicProductUrl, publicSiteLabel } from "../shared/public-product-links";
import { useAdminPermissions } from "../shared/use-admin-permissions";
import { captureAdminProductsReturnState } from "./admin-products-return-state";
import { availabilityPill, formatPriceSummary, getAvailabilityToggleState, getVisibilityToggleState, orderabilityPill, pricingReasonRu, unavailableReasonRu, visibilityPill } from "./admin-products-presentation";
import type { AdminProductsTableProps } from "./admin-products-table";
import type { AdminProductsTableItem } from "./admin-types";
import "./admin-products-grid.css";

type CardProps = Pick<AdminProductsTableProps, "productsReturnHref" | "sourceById" | "onUpdateProductStatus" | "onMarkProductViewed" | "onMarkProductAgainViewed"> & {
  product: AdminProductsTableItem;
  updatingStatus: boolean;
  canEdit: boolean;
  onRememberState: (event: MouseEvent) => void;
};

function ProductCard({ product, productsReturnHref, sourceById, onUpdateProductStatus, onMarkProductViewed, onMarkProductAgainViewed, updatingStatus, canEdit, onRememberState }: CardProps) {
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const hidden = String(product.visibility_status || "").trim().toLowerCase() === "hidden";
  const byOrder = String(product.availability_mode || "").trim().toLowerCase() === "by_order";
  const orderabilityStatus = String(product.orderability_status || "").trim().toLowerCase();
  const canSwitchToInStock = canSwitchAvailabilityToInStock(orderabilityStatus);
  const reason = orderabilityStatus === "unavailable" ? unavailableReasonRu(product.status_reason) : null;
  const visibility = visibilityPill(product);
  const availability = availabilityPill(product);
  const orderability = orderabilityPill(product);
  const price = getProductPriceSummary(product);
  const pricingReason = price?.final_display_price == null ? pricingReasonRu(product.pricing_reason) : null;
  const filters = (product.internal_category_names || []).map((item) => String(item || "").trim()).filter(Boolean);
  const filtersText = filters.join(", ") || (product.internal_category_name || "").trim() || "—";
  const source = product.source_id === null ? undefined : sourceById.get(product.source_id);
  const sourceLabel = getProductSourceLabel({ sourceName: product.source_name || source?.name, sourceMode: product.source_mode, emptyLabel: "Источник" });
  const externalUrl = toExternalHttpUrl(product.url);
  const adminHref = `/product/${product.id}`;
  const linkState = { fromControlPanel: true, adminReturnHref: productsReturnHref };

  return (
    <article className="admin-products-grid__card">
      <div className="admin-products-grid__photo-wrap">
        <Link to={adminHref} state={linkState} onClick={onRememberState} className="admin-products-grid__photo" aria-label={`Открыть товар ${product.title}`}>
          <ImageWithFallback src={getProductPrimaryImageUrl(product, { w: 432, h: 576, q: 70 })} alt={product.title} className="admin-products-grid__image" placeholderClassName="admin-products-grid__placeholder photo-placeholder" placeholderText={product.image_count > 0 ? `${product.image_count} фото` : "Нет фото"} loadingText={product.image_count > 0 ? "Загружаем..." : "Нет фото"} />
        </Link>
        {product.is_new ? (
          <button type="button" className="products-table-new-badge admin-products-grid__badge" title="Вы еще не открывали этот товар" onClick={() => onMarkProductViewed(product.id)}>NEW</button>
        ) : product.is_again ? (
          <button type="button" className="products-table-again-badge admin-products-grid__badge" title="Товар снова появился в источнике" onClick={() => onMarkProductAgainViewed(product.id)}>AGAIN</button>
        ) : null}
      </div>
      <div className="admin-products-grid__body">
        <div className="admin-products-grid__designer">{(product.display_designer_name || product.designer_name || product.source_designer_name || "").trim() || "—"}</div>
        <Link className="admin-products-grid__title" to={adminHref} state={linkState} onClick={onRememberState}>{product.title}</Link>
        <button type="button" className={`admin-products-grid__filters${filtersExpanded ? " admin-products-grid__filters--expanded" : ""}`} onClick={() => setFiltersExpanded((current) => !current)} aria-expanded={filtersExpanded} title="Каталоги и фильтры">
          {filtersText}
        </button>
        <div className="admin-products-grid__prices">
          <strong title={pricingReason || undefined}>{formatPriceSummary(price?.final_display_price, price?.final_currency ?? "RUB", Boolean(price?.final_has_range))}</strong>
          <span>Источник: {formatPriceSummary(price?.source_display_price, price?.source_currency, Boolean(price?.source_has_range))}</span>
          {pricingReason ? <span>{pricingReason}</span> : null}
        </div>
        <div className="admin-products-grid__links">
          <a href={publicProductUrl(product.id)} target="_blank" rel="noreferrer" aria-label={publicSiteLabel()} title={publicSiteLabel()}><Globe size={18} /></a>
          {externalUrl ? <a href={externalUrl} target="_blank" rel="noreferrer" aria-label={sourceLabel} title={sourceLabel}><ExternalLink size={18} /></a> : <span aria-label={`${sourceLabel}: ссылка недоступна`} title={`${sourceLabel}: ссылка недоступна`}><ExternalLink size={18} /></span>}
        </div>
        <div className="admin-products-grid__statuses">
          {canEdit ? <button type="button" className={`${visibility.cls} products-table-status-btn products-table-status-btn--state-pill`} disabled={updatingStatus} aria-pressed={!hidden} title={hidden ? "Показать товар" : "Скрыть товар"} onClick={() => void onUpdateProductStatus(product.id, getVisibilityToggleState(product))}>{visibility.label}</button> : <span className={visibility.cls}>{visibility.label}</span>}
          {canEdit ? <button type="button" className={`${availability.cls} products-table-status-btn products-table-status-btn--state-pill`} disabled={updatingStatus || (byOrder && !canSwitchToInStock)} aria-pressed={byOrder} title={byOrder ? (getAvailabilityModeLockedReason(orderabilityStatus) || "Переключить на В наличии") : "Переключить на Под заказ"} onClick={() => { const nextState = getAvailabilityToggleState(product); if (nextState) void onUpdateProductStatus(product.id, nextState); }}>{availability.label}</button> : <span className={availability.cls}>{availability.label}</span>}
          <span className={orderability.cls} title={reason || undefined}>{orderability.label}</span>
          {reason ? <span className="admin-products-grid__reason">{reason}</span> : null}
        </div>
      </div>
    </article>
  );
}

export function AdminProductsGrid({ tableLoading, tableProducts, productsReturnHref, sourceById, tableLoadingMore, productsSentinelRef, statusUpdatingProductId, onUpdateProductStatus, onMarkProductViewed, onMarkProductAgainViewed }: AdminProductsTableProps) {
  const permissions = useAdminPermissions();
  const canEdit = permissions.ready && permissions.canEdit("control.showcase");
  const rememberState = useCallback((event: MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    captureAdminProductsReturnState({ href: productsReturnHref, scrollY: window.scrollY, loadedCount: tableProducts.length });
  }, [productsReturnHref, tableProducts.length]);

  return (
    <div className="admin-products-grid-wrap">
      <div className="admin-products-grid">
        {!tableLoading && tableProducts.map((product) => <ProductCard key={product.id} product={product} productsReturnHref={productsReturnHref} sourceById={sourceById} updatingStatus={statusUpdatingProductId === product.id} canEdit={canEdit} onUpdateProductStatus={onUpdateProductStatus} onMarkProductViewed={onMarkProductViewed} onMarkProductAgainViewed={onMarkProductAgainViewed} onRememberState={rememberState} />)}
        {(tableLoading || tableLoadingMore) && Array.from({ length: tableLoading ? 8 : 2 }, (_, index) => <div key={`loading-${index}`} className="admin-products-grid__skeleton" aria-label="Загрузка товара" />)}
      </div>
      {!tableLoading && tableProducts.length === 0 ? <EmptyState compact title="По текущим фильтрам товаров нет" /> : null}
      <div ref={productsSentinelRef} className="products-sentinel" />
    </div>
  );
}
