import { API_BASE } from "../shared/admin-auth";
import { apiJson } from "../shared/api-client";
import type {
  AdminFilterAssignmentRebuildStatus,
  AdminFiltersCategoriesPayload,
  AdminManualProductsPage,
  AdminRuleManualProduct,
} from "./admin-filters-categories-types";

type AdminFiltersCategoriesWritePayload = Pick<
  AdminFiltersCategoriesPayload,
  "filters" | "categories" | "custom_catalogs" | "hidden_product_ids"
>;

export async function fetchAdminFiltersCategoriesState(): Promise<AdminFiltersCategoriesPayload> {
  return apiJson<AdminFiltersCategoriesPayload>(`${API_BASE}/admin/taxonomy/editor`);
}

export async function searchAdminFiltersCategoriesProductLibrary(query: string, limit = 8): Promise<AdminRuleManualProduct[]> {
  const searchParams = new URLSearchParams();
  searchParams.set("q", query);
  searchParams.set("limit", String(limit));
  const payload = await apiJson<{ items: AdminRuleManualProduct[] }>(
    `${API_BASE}/admin/taxonomy/editor/product-library?${searchParams.toString()}`
  );
  return payload.items;
}

export async function fetchAdminFiltersCategoriesManualProducts(
  scope: "filter" | "custom_catalog",
  nodeId: number,
  offset: number,
  limit = 12,
): Promise<AdminManualProductsPage> {
  const searchParams = new URLSearchParams();
  searchParams.set("scope", scope);
  searchParams.set("node_id", String(nodeId));
  searchParams.set("offset", String(offset));
  searchParams.set("limit", String(limit));
  return apiJson<AdminManualProductsPage>(
    `${API_BASE}/admin/taxonomy/editor/manual-products?${searchParams.toString()}`
  );
}

export async function revealAdminProductVisibility(productId: number): Promise<{
  id?: number;
  visibility_status?: string;
  is_manually_hidden?: boolean;
}> {
  return apiJson(`${API_BASE}/products/${productId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ visibility_status: "visible" }),
  });
}

export async function fetchAdminFilterAssignmentRebuildStatus(): Promise<AdminFilterAssignmentRebuildStatus> {
  return apiJson<AdminFilterAssignmentRebuildStatus>(`${API_BASE}/admin/taxonomy/editor/filter-assignment-rebuild`);
}

export async function requestAdminFilterAssignmentRebuild(): Promise<{
  ok: boolean;
  started: boolean;
  status: AdminFilterAssignmentRebuildStatus;
}> {
  return apiJson(`${API_BASE}/admin/taxonomy/editor/filter-assignment-rebuild`, {
    method: "POST",
  });
}

export function buildAdminFiltersCategoriesWritePayload(payload: AdminFiltersCategoriesWritePayload) {
  return {
    filters: payload.filters.map(function buildFilter(node) {
      return {
        id: node.id,
        label: node.label,
        display_label: node.display_label,
        mobile_pair_root_id: node.mobile_pair_root_id,
        node_kind: node.node_kind,
        is_enabled: node.is_enabled,
        restrict_by_gender: node.restrict_by_gender,
        rules: {
          local_category_keywords: [...node.rules.local_category_keywords],
          title_keywords: [...node.rules.title_keywords],
          manual_product_ids: [...node.rules.manual_product_ids],
        },
        children: node.children.map(buildFilter),
      };
    }),
    categories: payload.categories.map((category) => ({
      id: category.id,
      label: category.label,
      behavior: category.behavior,
      system_filter_value: category.system_filter_value ?? null,
      attachments: category.attachments.map((attachment) => ({
        id: attachment.id,
        kind: attachment.kind,
        ref_id: attachment.ref_id,
        hidden_node_ids: [...attachment.hidden_node_ids],
      })),
      children: [],
    })),
    custom_catalogs: payload.custom_catalogs.map((catalog) => ({
      id: catalog.id,
      label: catalog.label,
      description: catalog.description,
      is_enabled: catalog.is_enabled,
      manual_product_ids: [...catalog.manual_product_ids],
    })),
    hidden_product_ids: [...payload.hidden_product_ids],
  };
}

export async function saveAdminFiltersCategoriesState(payload: AdminFiltersCategoriesWritePayload): Promise<AdminFiltersCategoriesPayload> {
  return apiJson<AdminFiltersCategoriesPayload>(`${API_BASE}/admin/taxonomy/editor`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildAdminFiltersCategoriesWritePayload(payload)),
  });
}
