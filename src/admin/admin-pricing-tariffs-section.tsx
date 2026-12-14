import { useAdminEditPermission } from "../shared/admin-edit-permission-context";
import type { Dispatch, SetStateAction } from "react";
import { Trash2 } from "lucide-react";
import type { PricingSupplier } from "../shared/live-data-context";
import { HelpHint } from "./help-hint";

type Props = {
  mainPricingSuppliers: PricingSupplier[];
  altSuppliersByMainId: Map<number, PricingSupplier[]>;
  tariffRangesDrafts: Record<number, Array<{ id: string; min_kg: string; max_kg: string; rub: string }>>;
  setTariffRangesDrafts: Dispatch<SetStateAction<Record<number, Array<{ id: string; min_kg: string; max_kg: string; rub: string }>>>>;
  tariffNameDrafts: Record<number, string>;
  setTariffNameDrafts: Dispatch<SetStateAction<Record<number, string>>>;
  onDeleteSupplier: (supplierId: number) => Promise<void>;
  onRemoveTariffRange: (supplierId: number, rowId: string) => void;
  onAddTariffRange: (supplierId: number) => void;
  onCreateAltSupplier: (mainSupplierId: number) => Promise<void>;
  newSupplierName: string;
  setNewSupplierName: Dispatch<SetStateAction<string>>;
  onCreateMainSupplier: () => Promise<void>;
};

export function AdminPricingTariffsSection({
  mainPricingSuppliers,
  altSuppliersByMainId,
  tariffRangesDrafts,
  setTariffRangesDrafts,
  tariffNameDrafts,
  setTariffNameDrafts,
  onDeleteSupplier,
  onRemoveTariffRange,
  onAddTariffRange,
  onCreateAltSupplier,
  newSupplierName,
  setNewSupplierName,
  onCreateMainSupplier,
}: Props) {
  // Формулы и тарифы меняют цены — только при праве редактирования.
  const canEdit = useAdminEditPermission();

  return (
    <>
      <h3 className="with-help">
        Тарифы SSR
        <HelpHint text="Для каждого базового тарифа можно создать только 1 альтернативу." />
      </h3>
      <div className="pricing-source-map-list">
        {mainPricingSuppliers.map((supplier) => {
          const altItems = altSuppliersByMainId.get(supplier.id) || [];
          const altItem = altItems[0] || null;
          const renderTariffCard = (item: PricingSupplier, title: string, isAltCard: boolean) => {
            const rows = tariffRangesDrafts[item.id] || [];
            return (
              <div key={`tariff-card-${item.id}`} className="card pricing-tariff-card">
                <div className="pricing-tariff-card-head">
                  <label className="pricing-tariff-name">
                    <span>Название</span>
                    <input
                    disabled={!canEdit}
                    readOnly={!canEdit || isAltCard}
                    type="text"
                    value={isAltCard ? title : (tariffNameDrafts[item.id] ?? title)}
                    onChange={
                      isAltCard
                        ? undefined
                        : (event) => setTariffNameDrafts((prev) => ({ ...prev, [item.id]: event.target.value }))
                    }
                    placeholder="Название тарифа"
                    />
                  </label>
                  <div className="pricing-tariff-card-head-actions">
                    <button
                      type="button"
                      className={isAltCard ? "btn-danger-soft" : undefined}
                      hidden={!canEdit}
                      onClick={() => void onDeleteSupplier(item.id)}
                    >
                      Удалить
                    </button>
                  </div>
                </div>
                <div className="pricing-tariff-head">
                  <span>Мин. вес (кг)</span>
                  <span>Макс. вес (кг)</span>
                  <span>Цена (RUB)</span>
                  <span></span>
                </div>
                <div className="pricing-tariff-ranges-block">
                  {rows.map((row) => (
                    <div key={row.id} className="pricing-tariff-row">
                      <input
                        disabled={!canEdit}
                        readOnly={!canEdit}
                        type="text"
                        inputMode="decimal"
                        value={row.min_kg}
                        onChange={(event) => setTariffRangesDrafts((prev) => ({
                          ...prev,
                          [item.id]: (prev[item.id] || []).map((entry) => (entry.id === row.id ? { ...entry, min_kg: event.target.value } : entry)),
                        }))}
                      />
                      <input
                        disabled={!canEdit}
                        readOnly={!canEdit}
                        type="text"
                        inputMode="decimal"
                        placeholder="пусто = бесконечность"
                        value={row.max_kg}
                        onChange={(event) => setTariffRangesDrafts((prev) => ({
                          ...prev,
                          [item.id]: (prev[item.id] || []).map((entry) => (entry.id === row.id ? { ...entry, max_kg: event.target.value } : entry)),
                        }))}
                      />
                      <input
                        disabled={!canEdit}
                        readOnly={!canEdit}
                        type="text"
                        inputMode="decimal"
                        value={row.rub}
                        onChange={(event) => setTariffRangesDrafts((prev) => ({
                          ...prev,
                          [item.id]: (prev[item.id] || []).map((entry) => (entry.id === row.id ? { ...entry, rub: event.target.value } : entry)),
                        }))}
                      />
                      <button
                        type="button"
                        className="pricing-tariff-delete"
                        hidden={!canEdit}
                        aria-label="Удалить диапазон"
                        title="Удалить диапазон"
                        onClick={() => onRemoveTariffRange(item.id, row.id)}
                      >
                        <span className="pricing-tariff-delete-text">Удалить диапазон</span>
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                  <button type="button" hidden={!canEdit} onClick={() => onAddTariffRange(item.id)}>Добавить диапазон</button>
                </div>
              </div>
            );
          };
          return (
            <div key={`tariff-main-${supplier.id}`} className="pricing-tariff-main">
              {renderTariffCard(supplier, supplier.name, false)}
              {altItem ? (
                renderTariffCard(altItem, `ALT ${tariffNameDrafts[supplier.id] ?? supplier.name}`, true)
              ) : (
                <div className="card pricing-tariff-card pricing-tariff-card--alt-empty">
                  <button type="button" className="pricing-tariff-alt-create" hidden={!canEdit} onClick={() => void onCreateAltSupplier(supplier.id)}>
                    Создать альтернативный тариф
                  </button>
                </div>
              )}
            </div>
          );
        })}
        <div className="pricing-source-map-row pricing-tariff-create-row">
          <input
            disabled={!canEdit}
            readOnly={!canEdit}
            type="text"
            placeholder="Название нового тарифа"
            value={newSupplierName}
            onChange={(event) => setNewSupplierName(event.target.value)}
          />
          <button type="button" hidden={!canEdit} onClick={() => void onCreateMainSupplier()}>
            Создать тариф
          </button>
        </div>
      </div>
    </>
  );
}
