import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Globe2, Pencil, Trash2 } from "lucide-react";
import { EmptyState } from "../shared/empty-state";
import { SkeletonBlock } from "../shared/skeleton";
import { toExternalHttpUrl } from "../shared/external-links";
import { ImageWithFallback } from "../shared/image-with-fallback";
import { buildProductImageSource, productImageWidths } from "../shared/product-image";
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
  /** Ширина колонки в CSS px: по ней подбираем вариант фотографии. */
  columnWidth: number;
};

function ProductCard({ product, productsReturnHref, sourceById, onDeleteProduct, onUpdateProductStatus, onMarkProductViewed, onMarkProductAgainViewed, updatingStatus, deleting, canEdit, onRememberState, columnWidth }: CardProps) {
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
  // Фото занимает всю ширину колонки: берём варианты в 1x, 2x и 3x от неё,
  // чтобы картинка оставалась резкой на Retina и не мылилась.
  const image = buildProductImageSource(product.image_urls?.[0], {
    widths: productImageWidths(columnWidth),
    sizes: `${Math.round(columnWidth)}px`,
    fallbackWidth: Math.round(columnWidth * 2),
    quality: 82,
  });

  return (
    <article className="admin-products-grid__card" data-product-id={product.id}>
      <div className="admin-products-grid__photo-wrap">
        <Link to={adminHref} state={linkState} onClick={onRememberState} className="admin-products-grid__photo" aria-label={`Открыть товар ${product.title}`}>
          <ImageWithFallback src={image.src} srcSet={image.srcSet} sizes={image.sizes} alt={product.title} className="admin-products-grid__image" placeholderClassName="admin-products-grid__placeholder photo-placeholder" placeholderText={product.image_count > 0 ? `${product.image_count} фото` : "Нет фото"} loadingText={product.image_count > 0 ? "Загружаем..." : "Нет фото"} />
        </Link>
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
        {/* Причина недоступности идёт над плашками статусов: сами плашки */}
        {/* прижаты к низу карточки и не должны гулять вместе с текстом выше. */}
        {reason ? <span className="admin-products-grid__reason">{reason}</span> : null}
        <div className="admin-products-grid__statuses">
          {canEdit ? <button type="button" className={`${visibility.cls} products-table-status-btn products-table-status-btn--state-pill`} aria-pressed={!hidden} title={hidden ? "Показать товар" : "Скрыть товар"} onClick={() => void onUpdateProductStatus(product.id, "visibility")}>{visibility.label}</button> : <span className={visibility.cls}>{visibility.label}</span>}
          {canEdit ? <button type="button" className={`${availability.cls} products-table-status-btn products-table-status-btn--state-pill`} disabled={byOrder && !canSwitchToInStock} aria-pressed={byOrder} title={byOrder ? (getAvailabilityModeLockedReason(orderabilityStatus) || "Переключить на В наличии") : "Переключить на Под заказ"} onClick={() => { const nextState = getAvailabilityToggleState(product); if (nextState) void onUpdateProductStatus(product.id, "availability"); }}>{availability.label}</button> : <span className={availability.cls}>{availability.label}</span>}
          <span className={orderability.cls} title={reason || undefined}>{orderability.label}</span>
        </div>
        <div className="admin-products-grid__links">
          <div className="admin-products-grid__edit-actions">
            {canEdit ? <><Link className="products-table-icon-btn" to={adminHref} state={{ ...linkState, openEditMode: true }} onClick={onRememberState} aria-label="Редактировать товар" title="Редактировать товар"><Pencil size={17} /></Link><button ref={deleteRef} type="button" className="products-table-icon-btn products-table-icon-btn--danger" onClick={() => setDeleteOpen(true)} disabled={deleting} aria-label="Удалить товар" title="Удалить товар"><Trash2 size={17} /></button><DeleteConfirmPopover anchorRef={deleteRef} open={deleteOpen && !deleting} title={product.title} deleting={deleting} onClose={() => setDeleteOpen(false)} onConfirm={() => { setDeleteOpen(false); void onDeleteProduct(product.id); }} /></> : null}
          </div>
          {/* Плашки NEW и AGAIN стоят в нижнем ряду, между кнопками: */}
          {/* на фото они перекрывали снимок и терялись среди кнопок. */}
          <div className="admin-products-grid__badges">
            {product.is_new ? (
              <button type="button" className="products-table-new-badge admin-products-grid__badge" title="Вы еще не открывали этот товар" onClick={() => onMarkProductViewed(product.id)}>NEW</button>
            ) : product.is_again ? (
              <button type="button" className="products-table-again-badge admin-products-grid__badge" title="Товар снова появился в источнике" onClick={() => onMarkProductAgainViewed(product.id)}>AGAIN</button>
            ) : null}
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

/**
 * Число колонок и ширина колонки сетки.
 *
 * Размеры колонок задаёт CSS, поэтому берём их из вычисленных стилей:
 * своя формула в JavaScript рано или поздно разойдётся с вёрсткой, а
 * фотографии тогда грузятся не того размера и выглядят размыто.
 */
export function AdminProductsGridSkeletonCard({ index = 0 }: { index?: number }) {
  return <article className="admin-products-grid__card admin-products-grid__skeleton" aria-label="Загрузка товара">
    <SkeletonBlock className="admin-products-grid__skeleton-photo" />
    <div className="admin-products-grid__body">
      <SkeletonBlock className="admin-products-grid__skeleton-line" style={{ width: `${38 + (index % 3) * 12}%` }} />
      <SkeletonBlock className="admin-products-grid__skeleton-title" style={{ width: `${62 + (index % 3) * 12}%` }} />
      <SkeletonBlock className="admin-products-grid__skeleton-line" style={{ width: `${48 + (index % 2) * 18}%` }} />
      <SkeletonBlock className="admin-products-grid__skeleton-price" />
      <SkeletonBlock className="admin-products-grid__skeleton-line" style={{ width: "68%" }} />
      <div className="admin-products-grid__statuses">{[0, 1, 2].map((i) => <SkeletonBlock key={i} className="admin-products-grid__skeleton-status" />)}</div>
      <div className="admin-products-grid__links"><div className="admin-products-grid__edit-actions">{[0, 1].map((i) => <SkeletonBlock key={i} className="admin-products-grid__skeleton-button" />)}</div><div className="admin-products-grid__source-actions">{[0, 1].map((i) => <SkeletonBlock key={i} className="admin-products-grid__skeleton-button" />)}</div></div>
    </div>
  </article>;
}

function measureGrid(grid: HTMLElement): { columns: number; columnWidth: number } {
  const tracks = getComputedStyle(grid)
    .gridTemplateColumns
    .split(" ")
    .map((value) => Number.parseFloat(value))
    .filter((value) => Number.isFinite(value) && value > 0);
  if (tracks.length > 0) {
    return { columns: tracks.length, columnWidth: Math.round(tracks[0]) };
  }
  return { columns: 1, columnWidth: Math.max(1, Math.round(grid.clientWidth)) };
}

export function AdminProductsGrid({ tableLoading, tableProducts, productsReturnHref, sourceById, tableLoadingMore, productsSentinelRef, deletingProductId, statusUpdatingProductId, onDeleteProduct, onUpdateProductStatus, onMarkProductViewed, onMarkProductAgainViewed }: AdminProductsTableProps) {
  const [gridNode, setGridNode] = useState<HTMLDivElement | null>(null);
  const [gridColumns, setGridColumns] = useState(4);
  // Ширина колонки нужна карточкам: по ней подбирается вариант фотографии.
  const [columnWidth, setColumnWidth] = useState(240);
  const permissions = useAdminPermissions();
  const canEdit = permissions.ready && permissions.canEdit("control.showcase");
  const applyGridSize = useCallback((grid: HTMLElement) => {
    const measured = measureGrid(grid);
    setGridColumns(measured.columns);
    setColumnWidth(measured.columnWidth);
  }, []);
  // Ширину колонки узнаём сразу, до первой отрисовки карточек: иначе
  // браузер успеет взять слишком мелкий вариант фотографии и перекачает его.
  const gridRef = useCallback((node: HTMLDivElement | null) => {
    setGridNode(node);
    if (node) {
      applyGridSize(node);
    }
  }, [applyGridSize]);
  useEffect(() => {
    if (!gridNode) return;
    const observer = new ResizeObserver(() => applyGridSize(gridNode));
    observer.observe(gridNode);
    return () => observer.disconnect();
  }, [gridNode, applyGridSize]);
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
        {!tableLoading && tableProducts.map((product) => <ProductCard key={product.id} product={product} productsReturnHref={productsReturnHref} sourceById={sourceById} deleting={deletingProductId === product.id} updatingStatus={false} canEdit={canEdit} onDeleteProduct={onDeleteProduct} onUpdateProductStatus={onUpdateProductStatus} onMarkProductViewed={onMarkProductViewed} onMarkProductAgainViewed={onMarkProductAgainViewed} onRememberState={rememberState} columnWidth={columnWidth} />)}
        {(tableLoading || tableLoadingMore) && Array.from({ length: gridColumns * (tableLoading ? 2 : 1) }, (_, index) => <AdminProductsGridSkeletonCard key={`loading-${index}`} index={index} />)}
      </div>
      {!tableLoading && tableProducts.length === 0 ? <EmptyState compact title="По текущим фильтрам товаров нет" /> : null}
      <div ref={productsSentinelRef} className="products-sentinel" />
    </div>
  );
}
