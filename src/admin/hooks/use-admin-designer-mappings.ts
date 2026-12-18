import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  deleteAdminDesigner,
  fetchAdminDesignerMappings,
  markAdminBrandAgainViewed,
  markAdminBrandViewed,
  markAdminDesignerAgainViewed,
  markAdminDesignerViewed,
  markAllAdminDesignerViewsViewed,
  readAdminDesignerMappingsState,
  resetAdminDesignerManualState,
  resetAdminDesignerSource,
  saveAdminDesignerMappings,
  setAdminDesignerSourceEnabled,
  setAdminDesignerVisible,
  type DesignerViewKind,
} from "../admin-designers-api";
import type { AdminFinalDesigner, AdminDesignerSourceRow } from "../admin-types";

const AUTO_SAVE_DEBOUNCE_MS = 500;

function normalizeRow(row: AdminDesignerSourceRow): AdminDesignerSourceRow {
  return {
    source_brand: String(row.source_brand || "").trim(),
    source_product_count: Number.isFinite(row.source_product_count) ? Math.max(0, Math.trunc(row.source_product_count)) : 0,
    source_non_public_product_count: Number.isFinite(row.source_non_public_product_count) ? Math.max(0, Math.trunc(row.source_non_public_product_count)) : 0,
    source_public_product_count: Number.isFinite(row.source_public_product_count) ? Math.max(0, Math.trunc(row.source_public_product_count)) : 0,
    designer_name: String(row.designer_name || "").trim(),
    include_in_designers: Boolean(row.include_in_designers),
    is_admin_touched: Boolean(row.is_admin_touched),
    is_new: Boolean(row.is_new),
    is_again: Boolean(row.is_again),
  };
}

function normalizeText(value: string | null | undefined): string {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function createSignature(rows: readonly AdminDesignerSourceRow[]) {
  return rows
    .map((row) => {
      const normalized = normalizeRow(row);
      return `${normalized.source_brand}|${normalized.source_product_count}|${normalized.source_non_public_product_count}|${normalized.source_public_product_count}|${normalized.designer_name}|${normalized.include_in_designers}`;
    })
    .sort()
    .join("||");
}

function createDesignersSignature(designers: readonly AdminFinalDesigner[]) {
  return designers
    .map((designer) => {
      const id = String(designer.id || "").trim();
      const name = String(designer.name || "").trim();
      const description = String(designer.description || "").trim();
      const enabled = designer.is_enabled !== false;
      const touched = Boolean(designer.is_admin_touched);
      return `${id}|${name}|${description}|${enabled}|${touched}`;
    })
    .sort()
    .join("||");
}

function normalizeDesigner(designer: AdminFinalDesigner): AdminFinalDesigner {
  return {
    id: String(designer.id || "").trim(),
    name: String(designer.name || "").trim(),
    description: String(designer.description || "").trim(),
    is_enabled: designer.is_enabled !== false,
    is_admin_touched: Boolean(designer.is_admin_touched),
    is_new: Boolean(designer.is_new),
    is_again: Boolean(designer.is_again),
  };
}

function mergeServerRows(
  localRows: readonly AdminDesignerSourceRow[],
  serverRows: readonly AdminDesignerSourceRow[],
): AdminDesignerSourceRow[] {
  const serverByBrand = new Map(serverRows.map((row) => [row.source_brand, normalizeRow(row)]));
  return localRows.map((row) => {
    const server = serverByBrand.get(row.source_brand);
    if (!server) {
      return row;
    }
    return {
      ...row,
      source_product_count: server.source_product_count,
      source_non_public_product_count: server.source_non_public_product_count,
      source_public_product_count: server.source_public_product_count,
      include_in_designers: server.include_in_designers,
      is_admin_touched: server.is_admin_touched,
    };
  });
}


function createDesignerId() {
  return `designer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useAdminDesignerMappings(tab: string, pushToast: (message: string) => void) {
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [resettingDesignerIds, setResettingDesignerIds] = useState<ReadonlySet<string>>(() => new Set());
  const [resettingBrandNames, setResettingBrandNames] = useState<ReadonlySet<string>>(() => new Set());
  const [togglingDesignerIds, setTogglingDesignerIds] = useState<ReadonlySet<string>>(() => new Set());
  const [markAllViewedPending, setMarkAllViewedPending] = useState<DesignerViewKind | null>(null);
  const [rows, setRows] = useState<AdminDesignerSourceRow[]>(() => readAdminDesignerMappingsState().rows);
  const [designers, setDesigners] = useState<AdminFinalDesigner[]>(() => readAdminDesignerMappingsState().designers);
  const [baselineRows, setBaselineRows] = useState<AdminDesignerSourceRow[]>(() => readAdminDesignerMappingsState().rows);
  const [baselineDesigners, setBaselineDesigners] = useState<AdminFinalDesigner[]>(() => readAdminDesignerMappingsState().designers);
  const saveTimeoutRef = useRef<number | null>(null);
  const persistInFlightRef = useRef<Promise<void> | null>(null);
  const draftRevisionRef = useRef(0);
  const sourceToggleRevisionRef = useRef(new Map<string, number>());

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const payload = await fetchAdminDesignerMappings();
      draftRevisionRef.current += 1;
      const nextRows = payload.rows.map(normalizeRow);
      const nextDesigners = payload.designers.map(normalizeDesigner);
      setRows(nextRows);
      setDesigners(nextDesigners);
      setBaselineRows(nextRows);
      setBaselineDesigners(nextDesigners);
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Ошибка загрузки дизайнеров");
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    if (tab !== "designers") {
      return;
    }
    void load();
  }, [tab, load]);

  useEffect(() => {
    if (tab !== "designers") {
      return;
    }
    const handleRefresh = () => {
      void load();
    };
    window.addEventListener("admin:settings-transfer-applied", handleRefresh);
    return () => {
      window.removeEventListener("admin:settings-transfer-applied", handleRefresh);
    };
  }, [load, tab]);

  const onChangeDesignerName = useCallback((sourceBrand: string, designerName: string) => {
    draftRevisionRef.current += 1;
    setRows((prev) =>
      prev.map((row) => (row.source_brand === sourceBrand ? { ...row, designer_name: designerName } : row))
    );
  }, []);

  const onToggleIncludeInDesigners = useCallback((sourceBrand: string, includeInDesigners: boolean) => {
    const previousRow = rows.find((row) => row.source_brand === sourceBrand);
    const previousValue = previousRow?.include_in_designers ?? !includeInDesigners;
    const requestRevision = (sourceToggleRevisionRef.current.get(sourceBrand) ?? 0) + 1;
    sourceToggleRevisionRef.current.set(sourceBrand, requestRevision);
    draftRevisionRef.current += 1;
    const nextEnabled = includeInDesigners && (rows.find((row) => row.source_brand === sourceBrand)?.source_public_product_count ?? 0) > 0;
    setRows((prev) => prev.map((row) => row.source_brand === sourceBrand
      ? { ...row, include_in_designers: nextEnabled, is_admin_touched: !includeInDesigners }
      : row));
    setBaselineRows((prev) => prev.map((row) => row.source_brand === sourceBrand
      ? { ...row, include_in_designers: nextEnabled, is_admin_touched: !includeInDesigners }
      : row));

    void setAdminDesignerSourceEnabled(sourceBrand, includeInDesigners).then((actualEnabled) => {
      if (sourceToggleRevisionRef.current.get(sourceBrand) !== requestRevision) return;
      const update = (row: AdminDesignerSourceRow) => row.source_brand === sourceBrand
        ? { ...row, include_in_designers: actualEnabled, is_admin_touched: !includeInDesigners }
        : row;
      setRows((prev) => prev.map(update));
      setBaselineRows((prev) => prev.map(update));
      if (includeInDesigners) {
        pushToast(actualEnabled ? "Бренд включён" : "У бренда нет публичных товаров");
      } else {
        pushToast("Бренд выключен");
      }
    }).catch((error) => {
      if (sourceToggleRevisionRef.current.get(sourceBrand) !== requestRevision) {
        return;
      }
      draftRevisionRef.current += 1;
      setRows((prev) =>
        prev.map((row) => (row.source_brand === sourceBrand ? { ...row, include_in_designers: previousValue, is_admin_touched: Boolean(previousRow?.is_admin_touched) } : row))
      );
      setBaselineRows((prev) =>
        prev.map((row) => row.source_brand === sourceBrand
          ? { ...row, include_in_designers: previousValue, is_admin_touched: Boolean(previousRow?.is_admin_touched) }
          : row)
      );
      pushToast(error instanceof Error ? error.message : "Не удалось изменить видимость бренда");
    });
  }, [pushToast, rows]);

  const onChangeFinalDesignerName = useCallback((designerId: string, designerName: string) => {
    draftRevisionRef.current += 1;
    setDesigners((prev) =>
      prev.map((designer) => (designer.id === designerId ? { ...designer, name: designerName } : designer))
    );
  }, []);

  const onChangeFinalDesignerDescription = useCallback((designerId: string, description: string) => {
    draftRevisionRef.current += 1;
    setDesigners((prev) =>
      prev.map((designer) => (designer.id === designerId ? { ...designer, description } : designer))
    );
  }, []);

  const onCreateDesigner = useCallback((designerName: string) => {
    draftRevisionRef.current += 1;
    const normalizedDesignerName = String(designerName || "").trim();
    setDesigners((prev) => [
      {
        id: createDesignerId(),
        name: normalizedDesignerName,
        description: "",
        is_enabled: true,
        is_admin_touched: false,
      },
      ...prev,
    ]);
  }, []);

  const onDeleteDesigner = useCallback(async (designerId: string) => {
    draftRevisionRef.current += 1;
    if (saveTimeoutRef.current !== null) {
      window.clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    await persistInFlightRef.current;
    setSaving(true);
    try {
      const nextPayload = await deleteAdminDesigner(designerId);
      setRows(nextPayload.rows);
      setDesigners(nextPayload.designers);
      setBaselineRows(nextPayload.rows);
      setBaselineDesigners(nextPayload.designers);
      pushToast("Дизайнер удалён");
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Не удалось удалить дизайнера");
    } finally {
      setSaving(false);
    }
  }, [pushToast]);

  const onResetDesignerManualState = useCallback(async (designerId: string) => {
    draftRevisionRef.current += 1;
    if (saveTimeoutRef.current !== null) {
      window.clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    await persistInFlightRef.current;
    setResettingDesignerIds((current) => new Set(current).add(designerId));
    try {
      const designerName = normalizeText(designers.find((item) => item.id === designerId)?.name);
      const linkedSourceNames = new Set(rows.filter((row) => normalizeText(row.designer_name) === designerName).map((row) => row.source_brand));
      setResettingBrandNames((current) => new Set([...current, ...linkedSourceNames]));
      const nextPayload = await resetAdminDesignerManualState(designerId);
      const nextRowsByBrand = new Map(nextPayload.rows.map((row) => [row.source_brand, normalizeRow(row)]));
      const nextDesigners = nextPayload.designers.map(normalizeDesigner);
      for (const row of nextPayload.rows) {
        const next = normalizeRow(row);
        setRows((current) => current.map((item) => item.source_brand === next.source_brand ? { ...item, ...next } : item));
      }
      setBaselineRows((current) => current.map((row) => linkedSourceNames.has(row.source_brand) && nextRowsByBrand.has(row.source_brand)
        ? { ...row, ...nextRowsByBrand.get(row.source_brand)! }
        : row));
      setDesigners((current) => current.map((item) => (
        item.id === designerId ? (nextDesigners.find((next) => next.id === designerId) || item) : item
      )));
      setBaselineDesigners((current) => current.map((item) => (
        item.id === designerId ? (nextDesigners.find((next) => next.id === designerId) || item) : item
      )));
      pushToast("Состояние брендов дизайнера сброшено");
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Не удалось сбросить состояние дизайнера");
    } finally {
      setResettingDesignerIds((current) => {
        const next = new Set(current);
        next.delete(designerId);
        return next;
      });
      setResettingBrandNames((current) => {
        const next = new Set(current);
        for (const sourceBrand of rows.filter((row) => normalizeText(row.designer_name) === normalizeText(designers.find((item) => item.id === designerId)?.name)).map((row) => row.source_brand)) next.delete(sourceBrand);
        return next;
      });
    }
  }, [designers, pushToast, rows]);

  const onToggleDesignerVisible = useCallback((designerId: string, visible: boolean) => {
    const previousDesigner = designers.find((designer) => designer.id === designerId);
    draftRevisionRef.current += 1;
    setTogglingDesignerIds((current) => new Set(current).add(designerId));
    const optimistic = (designer: AdminFinalDesigner) => designer.id === designerId
      ? { ...designer, is_enabled: visible, is_admin_touched: true }
      : designer;
    setDesigners((prev) => prev.map(optimistic));
    setBaselineDesigners((prev) => prev.map(optimistic));

    void setAdminDesignerVisible(designerId, visible).then((payload) => {
      const serverDesigner = payload.designers.find((designer) => designer.id === designerId);
      if (serverDesigner) {
        const normalized = normalizeDesigner(serverDesigner);
        const applyServer = (designer: AdminFinalDesigner) => designer.id === designerId
          ? { ...designer, is_enabled: normalized.is_enabled, is_admin_touched: normalized.is_admin_touched }
          : designer;
        setDesigners((prev) => prev.map(applyServer));
        setBaselineDesigners((prev) => prev.map(applyServer));
      }
      setRows((prev) => mergeServerRows(prev, payload.rows));
      setBaselineRows((prev) => mergeServerRows(prev, payload.rows));
      pushToast(visible ? "Дизайнер показан на сайте" : "Дизайнер скрыт с сайта");
    }).catch((error) => {
      draftRevisionRef.current += 1;
      if (previousDesigner) {
        const rollback = (designer: AdminFinalDesigner) => designer.id === designerId
          ? {
              ...designer,
              is_enabled: previousDesigner.is_enabled !== false,
              is_admin_touched: Boolean(previousDesigner.is_admin_touched),
            }
          : designer;
        setDesigners((prev) => prev.map(rollback));
        setBaselineDesigners((prev) => prev.map(rollback));
      }
      pushToast(error instanceof Error ? error.message : "Не удалось изменить видимость дизайнера");
    }).finally(() => {
      setTogglingDesignerIds((current) => {
        const next = new Set(current);
        next.delete(designerId);
        return next;
      });
    });
  }, [designers, pushToast]);

  const onResetBrandManualState = useCallback(async (sourceBrand: string) => {
    draftRevisionRef.current += 1;
    if (saveTimeoutRef.current !== null) {
      window.clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    await persistInFlightRef.current;
    setResettingBrandNames((current) => new Set(current).add(sourceBrand));
    try {
      const payload = await resetAdminDesignerSource(sourceBrand);
      setRows((prev) => mergeServerRows(prev, payload.rows));
      setBaselineRows((prev) => mergeServerRows(prev, payload.rows));
      pushToast("Бренд сброшен");
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Не удалось сбросить бренд");
    } finally {
      setResettingBrandNames((current) => {
        const next = new Set(current);
        next.delete(sourceBrand);
        return next;
      });
    }
  }, [pushToast]);

  const onMarkAllViewed = useCallback(async (kind: DesignerViewKind) => {    if (markAllViewedPending) {
      return;
    }
    setMarkAllViewedPending(kind);
    try {
      const marked = await markAllAdminDesignerViewsViewed(kind);
      // Подтверждение просмотра снимает и бейдж AGAIN: появление бренда
      // или дизайнера тоже считается просмотренным.
      if (kind === "brands") {
        setRows((prev) => prev.map((row) => (
          row.is_new || row.is_again ? { ...row, is_new: false, is_again: false } : row
        )));
      } else {
        setDesigners((prev) => prev.map((designer) => (
          designer.is_new || designer.is_again ? { ...designer, is_new: false, is_again: false } : designer
        )));
      }
      pushToast(marked > 0 ? `Отмечено просмотренным: ${marked}` : "Всё уже просмотрено");
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Не удалось отметить просмотренным");
    } finally {
      setMarkAllViewedPending(null);
    }
  }, [markAllViewedPending, pushToast]);

  const onMarkBrandViewed = useCallback((sourceBrand: string) => {
    setRows((prev) => prev.map((row) => (
      row.source_brand === sourceBrand ? { ...row, is_new: false } : row
    )));
    markAdminBrandViewed(sourceBrand).catch((error) => {
      setRows((prev) => prev.map((row) => (
        row.source_brand === sourceBrand ? { ...row, is_new: true } : row
      )));
      pushToast(error instanceof Error ? error.message : "Не удалось отметить бренд просмотренным");
    });
  }, [pushToast]);

  const onMarkBrandAgainViewed = useCallback((sourceBrand: string) => {
    setRows((prev) => prev.map((row) => (
      row.source_brand === sourceBrand ? { ...row, is_again: false } : row
    )));
    markAdminBrandAgainViewed(sourceBrand).catch((error) => {
      setRows((prev) => prev.map((row) => (
        row.source_brand === sourceBrand ? { ...row, is_again: true } : row
      )));
      pushToast(error instanceof Error ? error.message : "Не удалось отметить AGAIN бренда");
    });
  }, [pushToast]);

  const onMarkDesignerViewed = useCallback((designerId: string) => {
    setDesigners((prev) => prev.map((designer) => (
      designer.id === designerId ? { ...designer, is_new: false } : designer
    )));
    markAdminDesignerViewed(designerId).catch((error) => {
      setDesigners((prev) => prev.map((designer) => (
        designer.id === designerId ? { ...designer, is_new: true } : designer
      )));
      pushToast(error instanceof Error ? error.message : "Не удалось отметить дизайнера просмотренным");
    });
  }, [pushToast]);

  const onMarkDesignerAgainViewed = useCallback((designerId: string) => {
    setDesigners((prev) => prev.map((designer) => (
      designer.id === designerId ? { ...designer, is_again: false } : designer
    )));
    markAdminDesignerAgainViewed(designerId).catch((error) => {
      setDesigners((prev) => prev.map((designer) => (
        designer.id === designerId ? { ...designer, is_again: true } : designer
      )));
      pushToast(error instanceof Error ? error.message : "Не удалось отметить AGAIN дизайнера");
    });
  }, [pushToast]);

  const persistState = useCallback(async (nextDraftRows: readonly AdminDesignerSourceRow[], nextDraftDesigners: readonly AdminFinalDesigner[]) => {
    const savedDraftRevision = draftRevisionRef.current;
    try {
      setSaving(true);
      const normalizedRows = nextDraftRows.map(normalizeRow);
      const normalizedDesigners = nextDraftDesigners.map(normalizeDesigner);
      const nextPayload = await saveAdminDesignerMappings({
        rows: normalizedRows,
        designers: normalizedDesigners,
      });
      // Keep the server baseline current even when a newer local interaction exists:
      // this makes the autosave queue persist that newer draft after this request.
      setBaselineRows(nextPayload.rows);
      setBaselineDesigners(nextPayload.designers);
      // A delayed response must not overwrite an interaction made while it was saving.
      if (draftRevisionRef.current !== savedDraftRevision) {
        return;
      }
      setRows(nextPayload.rows);
      setDesigners(nextPayload.designers);
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Ошибка сохранения дизайнеров");
    } finally {
      setSaving(false);
    }
  }, [pushToast]);

  const hasUnsavedChanges = useMemo(
    () => createSignature(rows) !== createSignature(baselineRows) || createDesignersSignature(designers) !== createDesignersSignature(baselineDesigners),
    [baselineDesigners, baselineRows, designers, rows]
  );
  const hasInvalidRows = useMemo(
    () => rows.some((row) => row.include_in_designers && !String(row.designer_name || "").trim()),
    [rows]
  );
  const hasInvalidDesigners = useMemo(
    () => designers.some((designer) => !String(designer.name || "").trim()),
    [designers]
  );

  useEffect(() => {
    if (tab !== "designers" || loading || saving || resettingDesignerIds.size > 0 || !hasUnsavedChanges || hasInvalidRows || hasInvalidDesigners) {
      return;
    }

    if (saveTimeoutRef.current !== null) {
      window.clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = window.setTimeout(() => {
      saveTimeoutRef.current = null;
      const request = persistState(rows, designers);
      persistInFlightRef.current = request;
      void request.finally(() => {
        if (persistInFlightRef.current === request) {
          persistInFlightRef.current = null;
        }
      });
    }, AUTO_SAVE_DEBOUNCE_MS);

    return () => {
      if (saveTimeoutRef.current !== null) {
        window.clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
    };
  }, [designers, hasInvalidDesigners, hasInvalidRows, hasUnsavedChanges, loading, persistState, resettingDesignerIds, rows, saving, tab]);

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current !== null) {
        window.clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  return {
    loading,
    saving,
    resettingDesignerIds,
    resettingBrandNames,
    togglingDesignerIds,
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
  };
}
