import type { AdminMePayload } from "./admin-auth";
import { hasAnyAdminPermission } from "./admin-permissions";

export type AdminScopeKey =
  | "control.showcase"
  | "control.sources"
  | "control.sync"
  | "control.dedup"
  | "control.categories"
  | "control.designers"
  | "control.pricing"
  | "control.weight"
  | "control.payments"
  | "control.content"
  | "control.site_access"
  | "control.settings_transfer";

export type AdminPermissionScope = {
  key: AdminScopeKey;
  label: string;
  read: string;
  edit: string;
};

/**
 * Разделы админки: каждый соответствует своему экрану и двум правам.
 * «Редактирование» без «Просмотра» не выдаётся, поэтому проверка прав
 * редактирования всегда требует и права просмотра.
 */
export const ADMIN_PERMISSION_SCOPES: readonly AdminPermissionScope[] = [
  { key: "control.showcase", label: "Витрина и товары", read: "control.showcase.read", edit: "control.showcase.edit" },
  { key: "control.sources", label: "Источники", read: "control.sources.read", edit: "control.sources.edit" },
  { key: "control.sync", label: "Синхронизация", read: "control.sync.read", edit: "control.sync.edit" },
  { key: "control.dedup", label: "Дедубликация", read: "control.dedup.read", edit: "control.dedup.edit" },
  { key: "control.categories", label: "Структура витрины", read: "control.categories.read", edit: "control.categories.edit" },
  { key: "control.designers", label: "Дизайнеры", read: "control.designers.read", edit: "control.designers.edit" },
  { key: "control.pricing", label: "Ценообразование", read: "control.pricing.read", edit: "control.pricing.edit" },
  { key: "control.weight", label: "Вес", read: "control.weight.read", edit: "control.weight.edit" },
  { key: "control.payments", label: "Платежи", read: "control.payments.read", edit: "control.payments.edit" },
  { key: "control.content", label: "Контент", read: "control.content.read", edit: "control.content.edit" },
  { key: "control.site_access", label: "Пароль сайта", read: "control.site_access.read", edit: "control.site_access.edit" },
  { key: "control.settings_transfer", label: "Перенос настроек", read: "control.settings_transfer.read", edit: "control.settings_transfer.edit" },
];

const SCOPES_BY_KEY = new Map(ADMIN_PERMISSION_SCOPES.map((scope) => [scope.key, scope]));

export function getAdminPermissionScope(key: AdminScopeKey): AdminPermissionScope {
  const scope = SCOPES_BY_KEY.get(key);
  if (!scope) {
    throw new Error(`Неизвестный раздел прав: ${key}`);
  }
  return scope;
}

/** Есть ли право «Просмотр» у раздела. */
export function canReadAdminScope(admin: AdminMePayload | null | undefined, key: AdminScopeKey): boolean {
  return hasAnyAdminPermission(admin, getAdminPermissionScope(key).read);
}

/** Есть ли право «Редактирование» (оно всегда требует «Просмотра»). */
export function canEditAdminScope(admin: AdminMePayload | null | undefined, key: AdminScopeKey): boolean {
  const scope = getAdminPermissionScope(key);
  return hasAnyAdminPermission(admin, scope.read) && hasAnyAdminPermission(admin, scope.edit);
}
