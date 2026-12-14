import { useAdminEditPermission } from "../shared/admin-edit-permission-context";
import type { Dispatch, SetStateAction } from "react";
import { formatCompactNumber } from "./admin-formatters";
import { HelpHint } from "./help-hint";
import type { TriCurrencyAmountKey, TriCurrencyDraft } from "./admin-types";

type SourceItem = {
  key: string;
  name: string;
  supplier_id: number | null;
  promo_factor: number;
  promo_only_no_discount: boolean;
};

type SourcePricingDraft = {
  supplierId: string;
  promoPercent: string;
  promoOnlyNoDiscount: boolean;
  buyout: TriCurrencyDraft;
};

type SupplierItem = {
  id: number;
  name: string;
};

type Props = {
  sources: SourceItem[];
  sourcePricingDrafts: Record<string, SourcePricingDraft>;
  setSourcePricingDrafts: Dispatch<SetStateAction<Record<string, SourcePricingDraft>>>;
  pricingSuppliers: SupplierItem[];
  setSourceBuyoutField: (sourceKey: string, field: TriCurrencyAmountKey, raw: string) => void;
};

function ensureDraft(sourceKey: string, sourceSupplierId: number, prev: Record<string, SourcePricingDraft>): SourcePricingDraft {
  return prev[sourceKey] || {
    supplierId: String(sourceSupplierId || ""),
    promoPercent: "0",
    promoOnlyNoDiscount: false,
    buyout: { currency: "USD", rub: "", usd: "", eur: "", gbp: "" },
  };
}

export function AdminPricingSourcesSection({
  sources,
  sourcePricingDrafts,
  setSourcePricingDrafts,
  pricingSuppliers,
  setSourceBuyoutField,
}: Props) {
  // Формулы и тарифы меняют цены — только при праве редактирования.
  const canEdit = useAdminEditPermission();

  return (
    <>
      <h3 className="with-help">
        Настройки по источникам
        <HelpHint text="Для каждого магазина выбирается тариф, доплата к выкупу и параметры промокода." />
      </h3>
      <div className="pricing-source-map-list">
        <div className="pricing-source-map-head">
          <span>Источник</span>
          <span>Тариф</span>
          <span>Выкуп + (USD)</span>
          <span>Выкуп + (EUR)</span>
          <span>PROMO (%)</span>
          <span>Промокод</span>
        </div>
        {sources.map((source) => {
          const draft = sourcePricingDrafts[source.key];
          const sourceSupplierRaw = Number(source.supplier_id ?? 0);
          return (
            <div key={source.key} className="pricing-source-map-row">
              <span className="muted">{source.name}</span>
              <div className="pricing-cell" data-label="Тариф">
                <select
                  disabled={!canEdit}
                  value={draft?.supplierId ?? String(sourceSupplierRaw || "")}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    setSourcePricingDrafts((prev) => ({
                      ...prev,
                      [source.key]: {
                        ...ensureDraft(source.key, sourceSupplierRaw, prev),
                        supplierId: nextValue,
                      },
                    }));
                  }}
                >
                  <option value="">Не выбран</option>
                  {pricingSuppliers.map((supplier) => (
                    <option key={`source-${source.key}-supplier-${supplier.id}`} value={supplier.id}>
                      {supplier.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="pricing-cell" data-label="Выкуп + (USD)">
                <input disabled={!canEdit} readOnly={!canEdit} type="text" inputMode="decimal" placeholder="—" value={draft?.buyout.usd ?? ""} onChange={(event) => setSourceBuyoutField(source.key, "usd", event.target.value)} />
              </div>
              <div className="pricing-cell" data-label="Выкуп + (EUR)">
                <input disabled={!canEdit} readOnly={!canEdit} type="text" inputMode="decimal" placeholder="—" value={draft?.buyout.eur ?? ""} onChange={(event) => setSourceBuyoutField(source.key, "eur", event.target.value)} />
              </div>
              <div className="pricing-cell" data-label="PROMO (%)">
                <div className="percent-input-wrap">
                <input
                  disabled={!canEdit}
                  readOnly={!canEdit}
                  type="text"
                  inputMode="decimal"
                  value={draft?.promoPercent ?? formatCompactNumber(Math.max(0, Math.min(100, (1 - Number(source.promo_factor ?? 1)) * 100)), 4)}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    setSourcePricingDrafts((prev) => ({
                      ...prev,
                      [source.key]: {
                        ...ensureDraft(source.key, sourceSupplierRaw, prev),
                        promoPercent: nextValue,
                      },
                    }));
                  }}
                />
                <span className="percent-input-sign">%</span>
              </div>
              </div>
              <div className="pricing-cell pricing-cell--row pricing-cell--promo" data-label="Промокод">
                <div className="promo-mode" role="group" aria-label={`Промокод: ${source.key}`}>
                  {[false, true].map((nextValue) => (
                    <button
                      key={String(nextValue)}
                      type="button"
                      disabled={!canEdit}
                      aria-pressed={(draft?.promoOnlyNoDiscount ?? Boolean(source.promo_only_no_discount)) === nextValue}
                      onClick={() => {
                    setSourcePricingDrafts((prev) => ({
                      ...prev,
                      [source.key]: {
                        ...ensureDraft(source.key, sourceSupplierRaw, prev),
                        promoOnlyNoDiscount: nextValue,
                      },
                    }));
                      }}
                    >{nextValue ? "Товарам без скидки" : "Всегда"}</button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
