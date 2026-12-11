import { useCallback, useEffect, useState } from "react";
import { API_BASE, authFetch } from "../../shared/admin-auth";
import type { SourceEntry } from "./admin-source-pricing-helpers";

export type PricingSourceEntry = SourceEntry & {
  key: string;
  name: string;
  supplier_name?: string | null;
};

type Params = {
  enabled: boolean;
};

/**
 * Настройки ценообразования по источникам.
 *
 * Список берётся с отдельного эндпоинта, доступного по праву
 * «Ценообразование — Просмотр»: таблица должна быть видна даже тем, у кого
 * нет прав на раздел «Источники».
 */
export function useAdminPricingSources({ enabled }: Params) {
  const [pricingSources, setPricingSources] = useState<PricingSourceEntry[]>([]);
  const [loadingPricingSources, setLoadingPricingSources] = useState(false);

  const refreshPricingSources = useCallback(async () => {
    if (!enabled) {
      setPricingSources([]);
      return;
    }
    setLoadingPricingSources(true);
    try {
      const res = await authFetch(`${API_BASE}/pricing/sources`);
      if (!res.ok) {
        setPricingSources([]);
        return;
      }
      const payload = (await res.json()) as PricingSourceEntry[];
      setPricingSources(Array.isArray(payload) ? payload : []);
    } catch {
      setPricingSources([]);
    } finally {
      setLoadingPricingSources(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refreshPricingSources();
  }, [refreshPricingSources]);

  return { pricingSources, refreshPricingSources, loadingPricingSources };
}
