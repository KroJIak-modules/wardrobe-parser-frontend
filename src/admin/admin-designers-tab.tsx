import { useAdminPermissions } from "../shared/use-admin-permissions";
import { ToggleSwitch } from "../shared/toggle-switch";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { PackageX, Trash2, X } from "lucide-react";
import type { AdminFinalDesigner, AdminDesignerSourceRow } from "./admin-types";
import type { DesignerViewKind } from "./admin-designers-api";
import { EmptyState } from "../shared/empty-state";
import { AdminDesignersSkeleton } from "../shared/skeleton";
import "./admin-designers-view-toggle.css";

type DesignersViewMode = "designers" | "sources";

const SOURCE_ROWS_BATCH = 60;
const DESIGNERS_BATCH = 20;
const RELATED_BRANDS_BATCH = 80;

type Props = {
  loading: boolean;
  rows: AdminDesignerSourceRow[];
  designers: AdminFinalDesigner[];
  markAllViewedPending: DesignerViewKind | null;
  onMarkAllViewed: (kind: DesignerViewKind) => void;
  onMarkBrandViewed: (sourceBrand: string) => void;
  onMarkBrandAgainViewed: (sourceBrand: string) => void;
  onMarkDesignerViewed: (designerId: string) => void;
  onMarkDesignerAgainViewed: (designerId: string) => void;
  onChangeDesignerName: (sourceBrand: string, designerName: string) => void;
  onToggleIncludeInDesigners: (sourceBrand: string, includeInDesigners: boolean) => void;
  onChangeFinalDesignerName: (designerId: string, designerName: string) => void;
  onChangeFinalDesignerDescription: (designerId: string, description: string) => void;
  onCreateDesigner: (designerName: string) => void;
  onDeleteDesigner: (designerId: string) => Promise<void>;
  onResetDesignerManualState: (designerId: string) => Promise<void>;
  onToggleDesignerVisible: (designerId: string, visible: boolean) => void;
  onResetBrandManualState: (sourceBrand: string) => Promise<void>;
  saving: boolean;
  resettingDesignerIds: ReadonlySet<string>;
  resettingBrandNames: ReadonlySet<string>;
  togglingDesignerIds: ReadonlySet<string>;
};

function normalizeText(value: string | null | undefined) {
  return String(value || "").trim();
}

function getProductCountLabel(count: number) {
  const absCount = Math.abs(count) % 100;
  const lastDigit = absCount % 10;

  if (absCount >= 11 && absCount <= 19) {
    return "товаров";
  }
  if (lastDigit === 1) {
    return "товар";
  }
  if (lastDigit >= 2 && lastDigit <= 4) {
    return "товара";
  }
  return "товаров";
}

function formatProductCount(count: number) {
  return `${count} ${getProductCountLabel(count)}`;
}

function isBrandIncluded(row: AdminDesignerSourceRow) {
  return Boolean(row.include_in_designers) && !row.is_disabled_by_designer;
}

function relatedBrandPillClassName(row: AdminDesignerSourceRow) {
  if (isBrandIncluded(row)) {
    return "designers-item__related-pill";
  }
  return row.is_admin_touched
    ? "designers-item__related-pill designers-item__related-pill--muted designers-item__related-pill--manual-off"
    : "designers-item__related-pill designers-item__related-pill--muted designers-item__related-pill--auto-off";
}

function relatedBrandTooltip(row: AdminDesignerSourceRow) {
  if (isBrandIncluded(row)) {
    return undefined;
  }
  if (row.is_admin_touched) {
    return "Бренд выключен вручную";
  }
  if (row.is_disabled_by_designer) {
    return "Бренд выключен вместе с дизайнером";
  }
  return "Бренд выключен автоматически: нет публичных товаров";
}

function RelatedBrandsField({
  designerId,
  rows,
}: {
  designerId: string;
  rows: AdminDesignerSourceRow[];
}) {
  const [visibleCount, setVisibleCount] = useState<number>(RELATED_BRANDS_BATCH);

  useEffect(() => {
    setVisibleCount(RELATED_BRANDS_BATCH);
  }, [designerId, rows.length]);

  const visibleRows = rows.slice(0, visibleCount);
  const hiddenCount = Math.max(0, rows.length - visibleRows.length);

  return (
    <div className="designers-item__field designers-item__field--related">
      <span className="designers-item__label">Связанные бренды</span>
      <div className="designers-item__related-list">
        {rows.length > 0 ? (
          visibleRows.map((row) => {
            const included = isBrandIncluded(row);
            const manualOff = !included && Boolean(row.is_admin_touched);
            return (
              <span
                key={`${designerId}-${row.source_brand}`}
                className={relatedBrandPillClassName(row)}
                data-tooltip={relatedBrandTooltip(row)}
              >
                {!included ? (
                  <span
                    className={`designers-item__related-pill-icon ${manualOff ? "designers-item__related-pill-icon--manual" : "designers-item__related-pill-icon--auto"}`}
                    aria-hidden="true"
                  >
                    {manualOff
                      ? <X strokeWidth={2.6} />
                      : <PackageX strokeWidth={2.2} />}
                  </span>
                ) : null}
                {`${row.source_brand} · ${formatProductCount(row.source_product_count)}`}
              </span>
            );
          })
        ) : (
          <span className="designers-item__related-pill designers-item__related-pill--muted">Нет связанных брендов</span>
        )}
      </div>
      {hiddenCount > 0 ? (
        <button
          type="button"
          className="designers-item__more"
          onClick={() => setVisibleCount((current) => current + RELATED_BRANDS_BATCH)}
        >
          {`Показать еще ${hiddenCount}`}
        </button>
      ) : null}
    </div>
  );
}

export function AdminDesignersTab({
  loading,
  rows,
  designers,
  markAllViewedPending,
  onMarkAllViewed,
  onMarkBrandViewed,
  onMarkBrandAgainViewed,
  onMarkDesignerViewed,
  onMarkDesignerAgainViewed,
  onChangeDesignerName,
  onToggleIncludeInDesigners,
  onChangeFinalDesignerName,
  onChangeFinalDesignerDescription,
  onCreateDesigner,
  onDeleteDesigner,
  onResetDesignerManualState,
  onToggleDesignerVisible,
  onResetBrandManualState,
  saving,
  resettingDesignerIds,
  resettingBrandNames,
  togglingDesignerIds,
}: Props) {
  const permissions = useAdminPermissions();
  // Переключение брендов и привязка дизайнеров меняют каталог — только при праве редактирования.
  const canEditDesigners = permissions.ready && permissions.canEdit("control.designers");

  const [search, setSearch] = useState<string>("");
  const [viewMode, setViewMode] = useState<DesignersViewMode>("sources");
  const [showOnlyNew, setShowOnlyNew] = useState<boolean>(false);
  const deferredSearch = useDeferredValue(search);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [sourceVisibleCount, setSourceVisibleCount] = useState<number>(SOURCE_ROWS_BATCH);
  const [designerVisibleCount, setDesignerVisibleCount] = useState<number>(DESIGNERS_BATCH);

  const designerNameOptions = useMemo(
    () =>
      [...new Set(rows.map((row) => normalizeText(row.designer_name)).filter(Boolean))].sort((left, right) =>
        left.localeCompare(right, "en", { numeric: true, sensitivity: "variant" })
      ),
    [rows]
  );

  const rowsByDesignerName = useMemo(() => {
    const groups = new Map<string, AdminDesignerSourceRow[]>();
    for (const row of rows) {
      const designerName = normalizeText(row.designer_name);
      if (!designerName) {
        continue;
      }
      const key = designerName;
      const bucket = groups.get(key);
      if (bucket) {
        bucket.push(row);
      } else {
        groups.set(key, [row]);
      }
    }
    return groups;
  }, [rows]);

  const designerProductCountByName = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const designerName = normalizeText(row.designer_name);
      if (!designerName) {
        continue;
      }
      const key = designerName;
      counts.set(key, (counts.get(key) ?? 0) + row.source_product_count);
    }
    return counts;
  }, [rows]);

  const designerItems = useMemo(() => {
    if (viewMode !== "designers" && !deferredSearch.trim()) {
      return [];
    }
    const validNameSet = new Set(designerNameOptions);
    const selectedNameByDesignerId = new Map(
      designers
        .map((designer) => {
          const name = normalizeText(designer.name);
          return [designer.id, validNameSet.has(name) ? name : ""];
        })
        .filter((entry) => entry[1])
    );

    return designers.map((designer) => {
      const rawName = normalizeText(designer.name);
      const nameKey = rawName;
      const hasValidName = Boolean(rawName) && validNameSet.has(nameKey);
      const linkedRows = hasValidName ? [...(rowsByDesignerName.get(nameKey) ?? [])] : [];
      linkedRows.sort((left, right) =>
        normalizeText(left.source_brand).localeCompare(normalizeText(right.source_brand), "en", {
          numeric: true,
          sensitivity: "base",
        })
      );

      const selectedByOthers = new Set(
        [...selectedNameByDesignerId.entries()]
          .filter(([designerId, selectedKey]) => designerId !== designer.id && selectedKey)
          .map(([, selectedKey]) => selectedKey)
      );
      const enabledSourceCount = linkedRows.filter(isBrandIncluded).length;

      return {
        designer,
        hasValidName,
        linkedRows,
        selectedByOthers,
        selectableNames: designerNameOptions,
        totalProductCount: linkedRows.reduce((sum, row) => sum + row.source_product_count, 0),
        nonPublicProductCount: linkedRows.reduce((sum, row) => sum + row.source_non_public_product_count, 0),
        publicProductCount: linkedRows.reduce(
          (sum, row) => sum + (row.include_in_designers ? row.source_public_product_count : 0),
          0,
        ),
        enabledSourceCount,
      };
    });
  }, [deferredSearch, designerNameOptions, designers, rowsByDesignerName, viewMode]);

  const filteredRows = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return rows.filter((row) => {
      if (showOnlyNew && !row.is_new) {
        return false;
      }
      if (!query) {
        return true;
      }
      const source = normalizeText(row.source_brand).toLowerCase();
      const designerName = normalizeText(row.designer_name).toLowerCase();
      return source.includes(query) || designerName.includes(query);
    });
  }, [deferredSearch, rows, showOnlyNew]);

  const filteredDesignerItems = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();

    return designerItems.filter((item) => {
      if (showOnlyNew && !item.designer.is_new) {
        return false;
      }
      if (!query) {
        return true;
      }
      const title = normalizeText(item.designer.name).toLowerCase();
      const description = normalizeText(item.designer.description).toLowerCase();
      const sources = item.linkedRows.map((row) => normalizeText(row.source_brand).toLowerCase()).join(" ");
      return title.includes(query) || description.includes(query) || sources.includes(query);
    });
  }, [deferredSearch, designerItems, showOnlyNew]);

  useEffect(() => {
    setSourceVisibleCount(SOURCE_ROWS_BATCH);
    setDesignerVisibleCount(DESIGNERS_BATCH);
  }, [deferredSearch, viewMode]);

  const visibleRows = useMemo(
    () => filteredRows.slice(0, sourceVisibleCount),
    [filteredRows, sourceVisibleCount]
  );
  const visibleDesignerItems = useMemo(
    () => filteredDesignerItems.slice(0, designerVisibleCount),
    [designerVisibleCount, filteredDesignerItems]
  );
  const canLoadMoreSources = viewMode === "sources" && visibleRows.length < filteredRows.length;
  const canLoadMoreDesigners = viewMode === "designers" && visibleDesignerItems.length < filteredDesignerItems.length;

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) {
          return;
        }
        if (canLoadMoreSources) {
          setSourceVisibleCount((current) => current + SOURCE_ROWS_BATCH);
        } else if (canLoadMoreDesigners) {
          setDesignerVisibleCount((current) => current + DESIGNERS_BATCH);
        }
      },
      { rootMargin: "320px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [canLoadMoreDesigners, canLoadMoreSources]);

  return (
    <div className="card designers-tab-card">
      <div className="designers-tab-head">
        <div className="designers-tab-title-block">
          <div className="designers-tab-title-row">
            <h2>Дизайнеры</h2>
            {canEditDesigners ? (
              <button
                type="button"
                className={viewMode === "designers" ? "designers-tab-create" : "designers-tab-create designers-tab-create--hidden"}
                disabled={saving}
                tabIndex={viewMode === "designers" ? undefined : -1}
                aria-hidden={viewMode === "designers" ? undefined : true}
                onClick={() => onCreateDesigner("")}
              >
                Создать дизайнера
              </button>
            ) : null}
          </div>
          <div className="designers-tab-summary">
            <div className="tabs designers-tab-modes" role="tablist" aria-label="Режим просмотра дизайнеров">
              <button
                type="button"
                className={viewMode === "sources" ? "tab tab--active" : "tab"}
                onClick={() => setViewMode("sources")}
              >
                {`Исходные бренды (${rows.length})`}
              </button>
              <button
                type="button"
                className={viewMode === "designers" ? "tab tab--active" : "tab"}
                onClick={() => setViewMode("designers")}
              >
                {`Дизайнеры каталога (${designers.length})`}
              </button>
            </div>
            <input
              className="input designers-tab-search"
              placeholder="Поиск по бренду или имени дизайнера"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <div className="designers-view-mode" role="group" aria-label="Показывать">
              <label className="designers-view-mode__option">
                <input
                  type="checkbox"
                  checked={!showOnlyNew}
                  onChange={(event) => {
                    if (event.target.checked) {
                      setShowOnlyNew(false);
                    }
                  }}
                />
                <span>Все</span>
              </label>
              <label className="designers-view-mode__option">
                <input
                  type="checkbox"
                  checked={showOnlyNew}
                  onChange={(event) => setShowOnlyNew(event.target.checked)}
                />
                <span>Новые</span>
              </label>
            </div>
            <div className="designers-tab-summary__actions">
            {canEditDesigners ? (
              <button
                type="button"
                onClick={() => onMarkAllViewed(viewMode === "sources" ? "brands" : "designers")}
                disabled={saving || markAllViewedPending !== null}
                data-tooltip={
                  viewMode === "sources"
                    ? "Пометить все бренды-источники как просмотренные"
                    : "Пометить всех дизайнеров каталога как просмотренные"
                }
              >
                {markAllViewedPending !== null ? "Отмечаем..." : "Отметить все просмотренным"}
              </button>
            ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="designers-list">
        {loading ? <AdminDesignersSkeleton rows={3} mode={viewMode} /> : null}
        {!loading && viewMode === "sources" && filteredRows.length === 0 ? <EmptyState compact title="Ничего не найдено" /> : null}
        {!loading && viewMode === "designers" && filteredDesignerItems.length === 0 ? <EmptyState compact title="Ничего не найдено" /> : null}

        {!loading && viewMode === "sources"
          ? visibleRows.map((row) => {
              const exactDesignerNameKey = normalizeText(row.designer_name);
              const relatedRows =
                rowsByDesignerName
                  .get(exactDesignerNameKey)
                  ?.filter((candidate) => candidate.source_brand !== row.source_brand)
                  .map((candidate) => candidate.source_brand) ?? [];
              const nextDesignerProductCount = designerProductCountByName.get(exactDesignerNameKey) ?? row.source_product_count;
              const currentDesignerProductCount = Math.max(0, nextDesignerProductCount - row.source_product_count);

              const brandIncluded = isBrandIncluded(row);
              const disabledByDesigner = Boolean(row.is_disabled_by_designer);
              const brandToggleTooltip = disabledByDesigner
                ? "Бренд выключен вместе с дизайнером"
                : !canEditDesigners
                  ? "Нужно право «Редактирование»"
                  : brandIncluded
                    ? "Исключить бренд из дизайнеров"
                    : row.is_admin_touched
                      ? "Бренд выключен вручную — включите, чтобы вернуть"
                      : "Бренд выключен автоматически: нет публичных товаров";

              return (
                <article
                  key={row.source_brand}
                  className={brandIncluded ? "designers-item designers-item--enabled" : "designers-item"}
                >
                  <div className="designers-item__header designers-item__header--between">
                    <div className="designers-item__actions">
                      {canEditDesigners && row.is_new ? (
                        <button
                          type="button"
                          className="designers-new-badge"
                          onClick={() => onMarkBrandViewed(row.source_brand)}
                          data-tooltip="Отметить бренд просмотренным"
                        >
                          NEW
                        </button>
                      ) : null}
                      {canEditDesigners && row.is_again ? (
                        <button
                          type="button"
                          className="designers-again-badge"
                          onClick={() => onMarkBrandAgainViewed(row.source_brand)}
                          data-tooltip="Бренд снова появился в источниках"
                        >
                          AGAIN
                        </button>
                      ) : null}
                    </div>
                    <div className="designers-item__actions">
                      {canEditDesigners && row.is_admin_touched ? (
                        <button
                          type="button"
                          className="designers-item__reset"
                          data-tooltip="Сбросить ручной запрет и вернуть автоматическое управление"
                          onClick={() => void onResetBrandManualState(row.source_brand)}
                          disabled={saving || resettingBrandNames.has(row.source_brand)}
                        >
                          Сбросить
                        </button>
                      ) : null}
                      <ToggleSwitch
                        checked={brandIncluded}
                        onChange={(checked) => onToggleIncludeInDesigners(row.source_brand, checked)}
                        disabled={saving || resettingBrandNames.has(row.source_brand) || !canEditDesigners || disabledByDesigner}
                        className="designers-item__toggle"
                        ariaLabel={
                          disabledByDesigner
                            ? "Бренд выключен вместе с дизайнером"
                            : brandIncluded
                              ? "Исключить бренд из дизайнеров"
                              : "Включить бренд в дизайнеры"
                        }
                        tooltip={brandToggleTooltip}
                      />
                    </div>
                  </div>

                  <div className="designers-item__fields">
                    <div className="designers-item__field">
                      <span className="designers-item__label">Название в источнике</span>
                      <div className="designers-item__field-body">
                        <div className="designers-item__readonly">{row.source_brand}</div>
                        <span className="designers-item__count-pill">{formatProductCount(row.source_product_count)}</span>
                      </div>
                    </div>

                    <label className="designers-item__field">
                      <span className="designers-item__label">Имя дизайнера</span>
                      <div className="designers-item__field-body">
                        <input
                          className="input"
                          value={row.designer_name}
                           disabled={saving || resettingBrandNames.has(row.source_brand) || !canEditDesigners}
                          readOnly={!canEditDesigners}
                          onChange={(event) => onChangeDesignerName(row.source_brand, event.target.value)}
                          placeholder="Например, Rick Owens"
                        />
                        <span className="designers-item__count-pill">
                          {`${nextDesignerProductCount} ${getProductCountLabel(nextDesignerProductCount)} (${currentDesignerProductCount} + ${row.source_product_count})`}
                        </span>
                      </div>
                    </label>

                    {relatedRows.length > 0 ? (
                      <div className="designers-item__field designers-item__field--related">
                        <span className="designers-item__label">Другие бренды с этим именем</span>
                        <div className="designers-item__related-list">
                          {relatedRows.map((sourceBrand) => (
                            <span key={`${row.source_brand}-${sourceBrand}`} className="designers-item__related-pill">
                              {sourceBrand}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </article>
              );
            })
          : null}

        {!loading && viewMode === "designers"
          ? visibleDesignerItems.map((item) => {
              return (
                <article
                  key={item.designer.id}
                  className={item.designer.is_enabled !== false ? "designers-item designers-item--enabled" : "designers-item designers-item--catalog"}
                >
                  <div className="designers-item__header designers-item__header--between">
                    <div className="designers-item__actions">
                      {canEditDesigners && item.designer.is_new ? (
                        <button
                          type="button"
                          className="designers-new-badge"
                          onClick={() => onMarkDesignerViewed(item.designer.id)}
                          data-tooltip="Отметить дизайнера просмотренным"
                        >
                          NEW
                        </button>
                      ) : null}
                      {canEditDesigners && item.designer.is_again ? (
                        <button
                          type="button"
                          className="designers-again-badge"
                          onClick={() => onMarkDesignerAgainViewed(item.designer.id)}
                          data-tooltip="У дизайнера снова появились товары"
                        >
                          AGAIN
                        </button>
                      ) : null}
                      <span className="designers-item__count-pill">
                        {`${formatProductCount(item.publicProductCount)} (${item.totalProductCount} - ${item.nonPublicProductCount})`}
                      </span>
                    </div>
                    <div className="designers-item__actions">
                      {canEditDesigners && item.designer.is_enabled === false ? (
                        <button
                          type="button"
                          className="designers-item__reset"
                          data-tooltip="Сбросить выключение дизайнера"
                          onClick={() => void onResetDesignerManualState(item.designer.id)}
                          disabled={resettingDesignerIds.has(item.designer.id)}
                        >
                          Сбросить
                        </button>
                      ) : null}
                      <ToggleSwitch
                        checked={item.designer.is_enabled !== false}
                        onChange={(checked) => onToggleDesignerVisible(item.designer.id, checked)}
                        disabled={
                          saving
                          || resettingDesignerIds.has(item.designer.id)
                          || togglingDesignerIds.has(item.designer.id)
                          || !canEditDesigners
                        }
                        className="designers-item__toggle"
                        tooltip={
                          !canEditDesigners
                            ? "Нужно право «Редактирование»"
                            : item.designer.is_enabled !== false
                              ? "Скрыть дизайнера на сайте"
                              : "Дизайнер выключен вручную — включите, чтобы вернуть на сайт"
                        }
                        ariaLabel={item.designer.is_enabled !== false ? "Скрыть дизайнера на сайте" : "Показать дизайнера на сайте"}
                      />
                      {canEditDesigners ? (
                        <button
                          type="button"
                          className="designers-item__delete designers-item__delete--icon"
                          data-tooltip="Удалить дизайнера"
                          aria-label={`Удалить дизайнера ${normalizeText(item.designer.name) || "без имени"}`}
                          onClick={() => void onDeleteDesigner(item.designer.id)}
                          disabled={saving}
                        >
                          <Trash2 className="icon-svg" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="designers-item__fields">
                    <label className="designers-item__field">
                      <span className="designers-item__label">Имя дизайнера</span>
                      <div className="designers-item__field-body">
                        <select
                          className="input"
                          value={item.hasValidName || !normalizeText(item.designer.name) ? item.designer.name : ""}
                          disabled={saving || resettingDesignerIds.has(item.designer.id) || !canEditDesigners}
                          onChange={(event) => onChangeFinalDesignerName(item.designer.id, event.target.value)}
                        >
                          <option value="" disabled={item.hasValidName}>
                            {!normalizeText(item.designer.name)
                              ? "Выберите имя"
                              : `Имя больше недоступно (${normalizeText(item.designer.name)})`}
                          </option>
                          {item.selectableNames.map((title) => (
                            <option
                              key={`${item.designer.id}-${title}`}
                              value={title}
                              disabled={item.selectedByOthers.has(title)}
                            >
                              {title}
                            </option>
                          ))}
                        </select>
                      </div>
                    </label>

                    <label className="designers-item__field designers-item__field--description">
                      <span className="designers-item__label">Описание</span>
                      <textarea
                        rows={4}
                        value={item.designer.description}
                        disabled={saving || !canEditDesigners}
                        onChange={(event) => onChangeFinalDesignerDescription(item.designer.id, event.target.value)}
                        placeholder="Описание дизайнера."
                      />
                    </label>
                    <RelatedBrandsField designerId={item.designer.id} rows={item.linkedRows} />
                  </div>
                </article>
              );
            })
          : null}

        {!loading && (canLoadMoreSources || canLoadMoreDesigners) ? (
          <div ref={loadMoreRef} className="designers-tab-load-more" aria-hidden="true" />
        ) : null}
      </div>
    </div>
  );
}
