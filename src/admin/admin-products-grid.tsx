import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Globe2, Pencil, Trash2 } from "lucide-react";
import { EmptyState } from "../shared/empty-state";
import { toExternalHttpUrl } from "../shared/external-links";
import { ImageWithFallback } from "../shared/image-with-fallback";
import { getProductPrimaryImageUrl } from "../shared/product-image";
import { getProductPriceSummary } from "../shared/product-pricing";
import { getProductSourceLabel } from "../shared/product-source-label";
import { canSwitchAvailabilityToInStock, getAvailabilityModeLockedReason } from "../shared/product-state";
import { publicProductUrl, publicSiteLabel } from "../shared/public-product-links";
import { useAdminPermissions } from "../shared/use-admin-permissions";
import { captureAdminProductsListAnchor, captureAdminProductsReturnState } from "./admin-products-return-state";
import { availabilityPill, formatPriceSummary, getAvailabilityToggleState, getVisibilityToggleState, orderabilityPill, pricingReasonRu, unavailableReasonRu, visibilityPill } from "./admin-products-presentation";
import { DeleteConfirmPopover, type AdminProductsTableProps } from "./admin-products-table";
import type { AdminProductsTableItem } from "./admin-types";
import "./admin-products-grid.css";

type CardProps = Pick<AdminProductsTableProps, "productsReturnHref" | "sourceById" | "onDeleteProduct" | "onUpdateProductStatus" | "onMarkProductViewed" | "onMarkProductAgainViewed"> & {
  product: AdminProductsTableItem;
  updatingStatus: boolean;
  canEdit: boolean;
  deleting: boolean;
  onRememberState: (event: MouseEvent) => void;
};

function ProductCard({ product, productsReturnHref, sourceById, onDeleteProduct, onUpdateProductStatus, onMarkProductViewed, onMarkProductAgainViewed, updatingStatus, deleting, canEdit, onRememberState }: CardProps) {
  const [showFilter, setShowFilter] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const deleteRef = useRef<HTMLButtonElement>(null);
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
    <article className="admin-products-grid__card" data-product-id={product.id}>
      <div className="admin-products-grid__photo-wrap">
        <Link to={adminHref} state={linkState} onClick={onRememberState} className="admin-products-grid__photo" aria-label={`Открыть товар ${product.title}`}>
          <ImageWithFallback src={getProductPrimaryImageUrl(product, { w: 864, h: 1152, q: 85 })} alt={product.title} className="admin-products-grid__image" placeholderClassName="admin-products-grid__placeholder photo-placeholder" placeholderText={product.image_count > 0 ? `${product.image_count} фото` : "Нет фото"} loadingText={product.image_count > 0 ? "Загружаем..." : "Нет фото"} />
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
        <div className="admin-products-grid__filters" onMouseEnter={(event) => { const text = event.currentTarget.querySelector(".admin-products-grid__filters-text"); setShowFilter(Boolean(text && text.scrollWidth > text.clientWidth)); }} onMouseLeave={() => setShowFilter(false)}>
          <span className="admin-products-grid__filters-text">{filtersText}</span>
          {showFilter ? <span className="admin-products-grid__filters-tooltip" role="tooltip">{filtersText}</span> : null}
        </div>
        <div className="admin-products-grid__prices">
          <strong title={pricingReason || undefined}>{formatPriceSummary(price?.final_display_price, price?.final_currency ?? "RUB", Boolean(price?.final_has_range))}</strong>
          <span>Источник: {formatPriceSummary(price?.source_display_price, price?.source_currency, Boolean(price?.source_has_range))}</span>
          {pricingReason ? <span>{pricingReason}</span> : null}
        </div>
        <div className="admin-products-grid__statuses">
          {canEdit ? <button type="button" className={`${visibility.cls} products-table-status-btn products-table-status-btn--state-pill`} aria-pressed={!hidden} title={hidden ? "Показать товар" : "Скрыть товар"} onClick={() => void onUpdateProductStatus(product.id, "visibility")}>{visibility.label}</button> : <span className={visibility.cls}>{visibility.label}</span>}
          {canEdit ? <button type="button" className={`${availability.cls} products-table-status-btn products-table-status-btn--state-pill`} disabled={byOrder && !canSwitchToInStock} aria-pressed={byOrder} title={byOrder ? (getAvailabilityModeLockedReason(orderabilityStatus) || "Переключить на В наличии") : "Переключить на Под заказ"} onClick={() => { const nextState = getAvailabilityToggleState(product); if (nextState) void onUpdateProductStatus(product.id, "availability"); }}>{availability.label}</button> : <span className={availability.cls}>{availability.label}</span>}
          <span className={orderability.cls} title={reason || undefined}>{orderability.label}</span>
        </div>
        {reason ? <span className="admin-products-grid__reason">{reason}</span> : null}
        <div className="admin-products-grid__links">
          <div className="admin-products-grid__edit-actions">
            {canEdit ? <><Link className="products-table-icon-btn" to={adminHref} state={{ ...linkState, openEditMode: true }} onClick={onRememberState} aria-label="Редактировать товар" title="Редактировать товар"><Pencil size={17} /></Link><button ref={deleteRef} type="button" className="products-table-icon-btn products-table-icon-btn--danger" onClick={() => setDeleteOpen(true)} disabled={deleting} aria-label="Удалить товар" title="Удалить товар"><Trash2 size={17} /></button><DeleteConfirmPopover anchorRef={deleteRef} open={deleteOpen && !deleting} title={product.title} deleting={deleting} onClose={() => setDeleteOpen(false)} onConfirm={() => { setDeleteOpen(false); void onDeleteProduct(product.id); }} /></> : null}
          </div>
          <div className="admin-products-grid__source-actions">
            <a className="products-table-icon-btn" href={publicProductUrl(product.id)} target="_blank" rel="noreferrer" aria-label={publicSiteLabel()} title={publicSiteLabel()}><Globe2 size={17} aria-hidden="true" /></a>
            {externalUrl ? <a className="products-table-icon-btn" href={externalUrl} target="_blank" rel="noreferrer" aria-label={sourceLabel} title={sourceLabel}><ExternalLink size={17} aria-hidden="true" /></a> : <span className="products-table-icon-btn admin-products-grid__action--disabled" aria-label={`${sourceLabel}: ссылка недоступна`} title={`${sourceLabel}: ссылка недоступна`}><ExternalLink size={17} aria-hidden="true" /></span>}
          </div>
        </div>
      </div>
    </article>
  );
}

export function AdminProductsGrid({ tableLoading, tableProducts, productsReturnHref, sourceById, tableLoadingMore, productsSentinelRef, deletingProductId, statusUpdatingProductId, onDeleteProduct, onUpdateProductStatus, onMarkProductViewed, onMarkProductAgainViewed }: AdminProductsTableProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [gridColumns, setGridColumns] = useState(4);
  const permissions = useAdminPermissions();
  const canEdit = permissions.ready && permissions.canEdit("control.showcase");
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const updateColumns = () => {
      const width = grid.clientWidth;
      const gap = width <= 600 ? 4 : 8;
      const minimum = width <= 600 ? (width - gap) / 2 : 240;
      setGridColumns(Math.max(1, Math.floor((width + gap) / (minimum + gap))));
    };
    updateColumns();
    const observer = new ResizeObserver(updateColumns);
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);
  const rememberState = useCallback((event: MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    captureAdminProductsReturnState({
      href: productsReturnHref,
      scrollY: window.scrollY,
      loadedCount: tableProducts.length,
      anchor: captureAdminProductsListAnchor(),
    });
  }, [productsReturnHref, tableProducts.length]);

  return (
    <div className="admin-products-grid-wrap">
      <div ref={gridRef} className="admin-products-grid">
        {!tableLoading && tableProducts.map((product) => <ProductCard key={product.id} product={product} productsReturnHref={productsReturnHref} sourceById={sourceById} deleting={deletingProductId === product.id} updatingStatus={false} canEdit={canEdit} onDeleteProduct={onDeleteProduct} onUpdateProductStatus={onUpdateProductStatus} onMarkProductViewed={onMarkProductViewed} onMarkProductAgainViewed={onMarkProductAgainViewed} onRememberState={rememberState} />)}
        {(tableLoading || tableLoadingMore) && Array.from({ length: gridColumns * (tableLoading ? 2 : 1) }, (_, index) => <div key={`loading-${index}`} className="admin-products-grid__skeleton" aria-label="Загрузка товара" />)}
      </div>
      {!tableLoading && tableProducts.length === 0 ? <EmptyState compact title="По текущим фильтрам товаров нет" /> : null}
      <div ref={productsSentinelRef} className="products-sentinel" />
    </div>
  );
}
