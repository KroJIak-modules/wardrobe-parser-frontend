import { API_BASE, authFetch } from "../shared/admin-auth";
import { apiJson } from "../shared/api-client";
import type { AdminFinalDesigner, AdminDesignerSourceRow } from "./admin-types";

export type AdminDesignerMappingsPayload = {
  rows: AdminDesignerSourceRow[];
  designers: AdminFinalDesigner[];
};

type InternalDesignerStore = {
  rows: AdminDesignerSourceRow[];
  designers: AdminFinalDesigner[];
};

let store: InternalDesignerStore = {
  rows: [],
  designers: [],
};

function normalizeText(value: string | null | undefined) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function cloneRows(rows: readonly AdminDesignerSourceRow[]) {
  return rows.map((row) => ({ ...row }));
}

function cloneDesigners(designers: readonly AdminFinalDesigner[]) {
  return designers.map((designer) => ({ ...designer }));
}

function clonePayload(payload: AdminDesignerMappingsPayload): AdminDesignerMappingsPayload {
  return {
    rows: cloneRows(payload.rows),
    designers: cloneDesigners(payload.designers),
  };
}

function normalizePayload(payload: AdminDesignerMappingsPayload): AdminDesignerMappingsPayload {
  return {
    rows: cloneRows(payload.rows).map((row) => ({
      source_brand: normalizeText(row.source_brand),
      source_product_count: Math.max(0, Math.trunc(Number(row.source_product_count) || 0)),
      source_non_public_product_count: Math.max(0, Math.trunc(Number(row.source_non_public_product_count) || 0)),
      source_public_product_count: Math.max(0, Math.trunc(Number(row.source_public_product_count) || 0)),
      designer_name: normalizeText(row.designer_name),
      include_in_designers: Boolean(row.include_in_designers),
      is_disabled_by_designer: Boolean(row.is_disabled_by_designer),
      is_admin_touched: Boolean(row.is_admin_touched),
      is_new: Boolean(row.is_new),
      is_again: Boolean(row.is_again),
    })),
    designers: cloneDesigners(payload.designers).map((designer) => ({
      id: normalizeText(designer.id),
      name: normalizeText(designer.name),
      description: String(designer.description || "").trim(),
      is_enabled: designer.is_enabled !== false,
      is_admin_touched: Boolean(designer.is_admin_touched),
      is_new: Boolean(designer.is_new),
      is_again: Boolean(designer.is_again),
    })),
  };
}

function writeStore(payload: AdminDesignerMappingsPayload): AdminDesignerMappingsPayload {
  const normalized = normalizePayload(payload);
  store = {
    rows: normalized.rows,
    designers: normalized.designers,
  };
  return clonePayload(normalized);
}

function buildPayload(): AdminDesignerMappingsPayload {
  return clonePayload({
    rows: store.rows,
    designers: store.designers,
  });
}

export async function fetchAdminDesignerMappings(): Promise<AdminDesignerMappingsPayload> {
  const payload = await apiJson<AdminDesignerMappingsPayload>(`${API_BASE}/admin/designers/editor`);
  return writeStore(payload);
}

export async function saveAdminDesignerMappings(payload: AdminDesignerMappingsPayload): Promise<AdminDesignerMappingsPayload> {
  const requestPayload = normalizePayload(payload);
  const saved = await apiJson<AdminDesignerMappingsPayload>(`${API_BASE}/admin/designers/editor`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(requestPayload),
  });
  const normalizedSaved = normalizePayload(saved);
  const savedRowsByBrand = new Map(normalizedSaved.rows.map((row) => [row.source_brand, row]));
  return writeStore({
    rows: requestPayload.rows.map((row) => savedRowsByBrand.get(row.source_brand) ?? row),
    designers: normalizedSaved.designers,
  });
}

export async function deleteAdminDesigner(designerId: string): Promise<AdminDesignerMappingsPayload> {
  const saved = await apiJson<AdminDesignerMappingsPayload>(
    `${API_BASE}/admin/designers/${encodeURIComponent(designerId)}`,
    { method: "DELETE" },
  );
  return writeStore(saved);
}

/**
 * Снимает ручное состояние брендов дизайнера.
 *
 * После сброса снова действует автоматическое правило: бренд с
 * публичными товарами включён, бренд без товаров выключен.
 */
export async function resetAdminDesignerManualState(designerId: string): Promise<Pick<AdminDesignerMappingsPayload, "rows" | "designers">> {
  const saved = await apiJson<Pick<AdminDesignerMappingsPayload, "rows" | "designers">>(
    `${API_BASE}/admin/designers/editor/designers/${encodeURIComponent(designerId)}/reset`,
    { method: "POST" },
  );
  return { ...saved, rows: saved.rows.map((row) => ({ ...row, is_new: false, is_again: false })) };
}

export async function setAdminDesignerVisible(
  designerId: string,
  isVisible: boolean,
): Promise<AdminDesignerMappingsPayload> {
  const saved = await apiJson<AdminDesignerMappingsPayload>(
    `${API_BASE}/admin/designers/editor/designers/${encodeURIComponent(designerId)}/visible`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_visible: isVisible }),
    },
  );
  return writeStore(saved);
}

export async function resetAdminDesignerSource(sourceBrand: string): Promise<AdminDesignerMappingsPayload> {
  const saved = await apiJson<AdminDesignerMappingsPayload>(
    `${API_BASE}/admin/designers/editor/sources/reset`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source_brand: sourceBrand }),
    },
  );
  return writeStore(saved);
}

export async function setAdminDesignerSourceEnabled(sourceBrand: string, includeInDesigners: boolean): Promise<boolean> {
  const payload = await apiJson<{ include_in_designers: boolean }>(
    `${API_BASE}/admin/designers/editor/sources/enabled`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source_brand: sourceBrand, include_in_designers: includeInDesigners }),
    },
  );
  return Boolean(payload.include_in_designers);
}

export type DesignerViewKind = "brands" | "designers";

async function postWithTimeout(url: string, payload?: object): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    return await authFetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: payload ? { "Content-Type": "application/json" } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function markAllAdminDesignerViewsViewed(kind: DesignerViewKind): Promise<number> {
  const response = await postWithTimeout(`${API_BASE}/admin/designers/${kind}/mark-all-viewed`);
  if (!response.ok) {
    throw new Error(`Mark all viewed API error: ${response.status}`);
  }
  const payload = (await response.json()) as { marked?: number; marked_again?: number };
  const marked = typeof payload.marked === "number" ? payload.marked : 0;
  const markedAgain = typeof payload.marked_again === "number" ? payload.marked_again : 0;
  return marked + markedAgain;
}

export async function markAdminBrandViewed(sourceBrand: string): Promise<void> {
  const response = await postWithTimeout(`${API_BASE}/admin/designers/brands/view`, { source_brand: sourceBrand });
  if (!response.ok) {
    throw new Error(`Mark brand viewed API error: ${response.status}`);
  }
}

export async function markAdminBrandAgainViewed(sourceBrand: string): Promise<void> {
  const response = await postWithTimeout(`${API_BASE}/admin/designers/brands/again-view`, { source_brand: sourceBrand });
  if (!response.ok) {
    throw new Error(`Mark brand AGAIN error: ${response.status}`);
  }
}

export async function markAdminDesignerViewed(designerId: string): Promise<void> {
  const response = await postWithTimeout(
    `${API_BASE}/admin/designers/designers/${encodeURIComponent(designerId)}/view`,
  );
  if (!response.ok) {
    throw new Error(`Mark designer viewed API error: ${response.status}`);
  }
}

export async function markAdminDesignerAgainViewed(designerId: string): Promise<void> {
  const response = await postWithTimeout(
    `${API_BASE}/admin/designers/designers/${encodeURIComponent(designerId)}/again-view`,
  );
  if (!response.ok) {
    throw new Error(`Mark designer AGAIN error: ${response.status}`);
  }
}

export function readAdminDesignerMappingsState(): AdminDesignerMappingsPayload {
  return buildPayload();
}

export function hydrateAdminDesignerMappings(payload: AdminDesignerMappingsPayload): AdminDesignerMappingsPayload {
  return writeStore(payload);
}
