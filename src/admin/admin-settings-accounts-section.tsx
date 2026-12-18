import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { API_BASE, authFetch, getAdminMeCached } from "../shared/admin-auth";
import { ADMIN_PERMISSION_SCOPES } from "../shared/admin-permission-scopes";
import { ToggleSwitch } from "../shared/toggle-switch";
import { AdminModal } from "../shared/admin-modal";
import {
  AdminSettingsInputFieldSkeleton,
  AdminSettingsLineSkeleton,
  SkeletonBlock,
} from "../shared/skeleton";

type ScopeItem = {
  key: string;
  read: string;
  edit: string;
};

type RoleItem = {
  id: number;
  name: string;
  description: string | null;
  permissions: string[];
  created_at: string;
  updated_at: string;
};

type UserItem = {
  id: number;
  login: string;
  is_active: boolean;
  is_superuser: boolean;
  role_id: number | null;
  role_name: string | null;
  permissions: string[];
  created_at: string;
  updated_at: string;
};

type BootstrapPayload = {
  scopes: ScopeItem[];
  roles: RoleItem[];
  users: UserItem[];
};

type MePayload = {
  user_id: number;
  login: string;
  role_name: string | null;
  is_superuser: boolean;
  is_active: boolean;
  permissions: string[];
};

type Props = {
  pushToast: (message: string, type?: "success" | "error") => void;
};

const SCOPE_LABELS: Record<string, string> = Object.fromEntries(
  ADMIN_PERMISSION_SCOPES.map((scope) => [scope.key, scope.label]),
);

const EMPTY_BOOTSTRAP: BootstrapPayload = {
  scopes: [],
  roles: [],
  users: [],
};

/** Пауза перед автосохранением прав роли. */
const ROLE_AUTOSAVE_DELAY_MS = 700;

async function readJsonOrError<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let detail = `Ошибка: ${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload?.detail) detail = String(payload.detail);
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

export function AdminSecurityAccountsSkeleton() {
  return (
    <div className="admin-accounts-layout" aria-hidden="true">
      <section className="admin-accounts-block">
        <div className="admin-accounts-block__head">
          <AdminSettingsLineSkeleton width={64} height={18} radius={6} />
          <SkeletonBlock className="admin-settings-skeleton-btn" style={{ width: 120, height: 32, borderRadius: 8 }} />
        </div>
        <div className="admin-accounts-list">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={`accounts-skeleton-role-${index}`} className="admin-accounts-role">
              <div className="admin-accounts-role__select">
                <AdminSettingsLineSkeleton width={`${38 + ((index * 13) % 26)}%`} height={14} radius={6} />
                <AdminSettingsLineSkeleton width={46} height={11} />
              </div>
              <SkeletonBlock style={{ width: 28, height: 28, borderRadius: 8, flex: "none" }} />
            </div>
          ))}
        </div>
        <div className="admin-accounts-form-grid">
          <AdminSettingsInputFieldSkeleton small width={58} />
        </div>
        <div className="admin-accounts-permissions-grid">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={`accounts-skeleton-scope-${index}`} className="admin-accounts-scope">
              <AdminSettingsLineSkeleton width={`${48 + ((index * 9) % 28)}%`} height={12} />
              <div className="admin-accounts-scope__actions">
                {[0, 1].map((rowIndex) => (
                  <SkeletonBlock key={rowIndex} style={{ width: "100%", height: 28, borderRadius: 10 }} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="admin-accounts-block">
        <div className="admin-accounts-block__head">
          <AdminSettingsLineSkeleton width={118} height={18} radius={6} />
        </div>
        <div className="admin-accounts-user-create-form">
          <div className="admin-accounts-form-grid admin-accounts-form-grid--users">
            {Array.from({ length: 3 }).map((_, index) => (
              <AdminSettingsInputFieldSkeleton key={`accounts-skeleton-user-field-${index}`} small width={58} />
            ))}
            <SkeletonBlock
              className="admin-settings-skeleton-btn"
              style={{ width: 170, height: 36, borderRadius: 8, alignSelf: "end" }}
            />
          </div>
        </div>
        <div className="admin-accounts-users-table-wrap">
          <table className="products-table admin-accounts-users-table">
            <thead>
              <tr>
                <th>Логин</th>
                <th>Пароль</th>
                <th>Роль</th>
                <th>Активен</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 3 }).map((_, index) => (
                <tr key={`accounts-skeleton-user-row-${index}`}>
                  <td><SkeletonBlock className="admin-settings-skeleton-input" style={{ minWidth: 120 }} /></td>
                  <td>
                    <div className="admin-accounts-password-row">
                      <SkeletonBlock className="admin-settings-skeleton-input" style={{ minWidth: 120 }} />
                      <SkeletonBlock className="admin-settings-skeleton-btn" style={{ width: 72, height: 36, borderRadius: 8 }} />
                    </div>
                  </td>
                  <td><SkeletonBlock className="admin-settings-skeleton-input" style={{ minWidth: 120 }} /></td>
                  <td><SkeletonBlock style={{ width: 46, height: 26, borderRadius: 999 }} /></td>
                  <td>
                    <div className="admin-accounts-row-actions">
                      {[0, 1].map((buttonIndex) => (
                        <SkeletonBlock
                          key={buttonIndex}
                          className="admin-settings-skeleton-btn"
                          style={{ width: 72, height: 36, borderRadius: 8 }}
                        />
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function AdminSettingsAccountsSection({ pushToast }: Props) {
  const [me, setMe] = useState<MePayload | null>(null);
  const [loadingMe, setLoadingMe] = useState<boolean>(true);
  const [bootstrap, setBootstrap] = useState<BootstrapPayload>(EMPTY_BOOTSTRAP);
  const [loadingBootstrap, setLoadingBootstrap] = useState<boolean>(true);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);

  const [editRoleName, setEditRoleName] = useState<string>("");
  const [editRolePermissions, setEditRolePermissions] = useState<Set<string>>(new Set<string>());
  const [isCreateRoleOpen, setIsCreateRoleOpen] = useState<boolean>(false);
  const [createRoleName, setCreateRoleName] = useState<string>("");
  const [createRolePermissions, setCreateRolePermissions] = useState<Set<string>>(new Set<string>());

  const [newUserLogin, setNewUserLogin] = useState<string>("");
  const [newUserPassword, setNewUserPassword] = useState<string>("");
  const [newUserRoleId, setNewUserRoleId] = useState<number | null>(null);

  const [passwordDraftByUserId, setPasswordDraftByUserId] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<boolean>(false);
  /** Состояние пользователей, сохранённое на сервере: по нему считаем «изменено». */
  const savedUsersRef = useRef<Map<number, { login: string; role_id: number | null }>>(new Map());


  const loadMe = useCallback(async () => {
    setLoadingMe(true);
    try {
      const payload = await getAdminMeCached();
      setMe(payload);
    } catch {
      setMe(null);
    } finally {
      setLoadingMe(false);
    }
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const response = await authFetch(`${API_BASE}/auth/accounts/bootstrap`);
      const payload = await readJsonOrError<BootstrapPayload>(response);
      setBootstrap(payload);
      savedUsersRef.current = new Map(
        (payload.users || []).map((user) => [user.id, { login: user.login, role_id: user.role_id }])
      );
      setSelectedRoleId((prev) => {
        if (prev != null && payload.roles.some((role) => role.id === prev)) {
          return prev;
        }
        return payload.roles[0]?.id ?? null;
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Не удалось загрузить аккаунты";
      pushToast(message, "error");
    } finally {
      setLoadingBootstrap(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  useEffect(() => {
    if (!me?.is_superuser) return;
    void loadBootstrap();
  }, [me?.is_superuser, loadBootstrap]);

  const selectedRole = useMemo(() => {
    return bootstrap.roles.find((role) => role.id === selectedRoleId) ?? null;
  }, [bootstrap.roles, selectedRoleId]);

  useEffect(() => {
    if (!selectedRole) return;
    setEditRoleName(selectedRole.name);
    setEditRolePermissions(new Set(selectedRole.permissions || []));
  }, [selectedRole?.id]);

  const closeCreateRoleModal = useCallback(() => {
    if (!busy) {
      setIsCreateRoleOpen(false);
    }
  }, [busy]);

  useEffect(() => {
    if (!isCreateRoleOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeCreateRoleModal();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeCreateRoleModal, isCreateRoleOpen]);

  const resetCreateRoleDraft = useCallback(() => {
    setCreateRoleName("");
    setCreateRolePermissions(new Set<string>());
  }, []);

  const toggleEditPermission = useCallback((permissionKey: string) => {
    setEditRolePermissions((prev) => {
      const next = new Set(prev);
      if (next.has(permissionKey)) {
        next.delete(permissionKey);
      } else {
        next.add(permissionKey);
      }
      return next;
    });
  }, []);

  const toggleCreatePermission = useCallback((permissionKey: string) => {
    setCreateRolePermissions((prev) => {
      const next = new Set(prev);
      if (next.has(permissionKey)) {
        next.delete(permissionKey);
      } else {
        next.add(permissionKey);
      }
      return next;
    });
  }, []);

  const onCreateRole = useCallback(async () => {
    const name = createRoleName.trim();
    if (!name) {
      pushToast("Введите название роли", "error");
      return;
    }
    setBusy(true);
    try {
      const response = await authFetch(`${API_BASE}/auth/accounts/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: null,
          permissions: Array.from(createRolePermissions),
        }),
      });
      await readJsonOrError<RoleItem>(response);
      pushToast("Роль создана");
      resetCreateRoleDraft();
      setIsCreateRoleOpen(false);
      await loadBootstrap();
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Не удалось создать роль", "error");
    } finally {
      setBusy(false);
    }
  }, [createRoleName, createRolePermissions, pushToast, resetCreateRoleDraft, loadBootstrap]);

  const onUpdateRole = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!selectedRole) return;
      const name = editRoleName.trim();
      if (!name) {
        pushToast("Введите название роли", "error");
        return;
      }
      setBusy(true);
      try {
        const response = await authFetch(`${API_BASE}/auth/accounts/roles/${selectedRole.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            description: null,
            permissions: Array.from(editRolePermissions),
          }),
        });
        await readJsonOrError<RoleItem>(response);
        if (!options?.silent) {
          pushToast("Роль обновлена");
        }
        await loadBootstrap();
      } catch (error) {
        pushToast(error instanceof Error ? error.message : "Не удалось обновить роль", "error");
      } finally {
        setBusy(false);
      }
    },
    [selectedRole, editRoleName, editRolePermissions, pushToast, loadBootstrap]
  );

  /* Права и название роли сохраняются сами: отдельной кнопки не нужно. */
  const roleDraftSignature = useMemo(() => {
    if (!selectedRole) {
      return "";
    }
    return JSON.stringify({
      name: editRoleName.trim(),
      permissions: Array.from(editRolePermissions).sort(),
    });
  }, [editRoleName, editRolePermissions, selectedRole]);

  const roleSavedSignature = useMemo(() => {
    if (!selectedRole) {
      return "";
    }
    return JSON.stringify({
      name: selectedRole.name.trim(),
      permissions: Array.from(selectedRole.permissions || []).sort(),
    });
  }, [selectedRole]);

  useEffect(() => {
    if (!selectedRole || busy) {
      return;
    }
    if (!roleDraftSignature || roleDraftSignature === roleSavedSignature) {
      return;
    }
    const timer = window.setTimeout(() => {
      void onUpdateRole({ silent: true });
    }, ROLE_AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [busy, onUpdateRole, roleDraftSignature, roleSavedSignature, selectedRole]);

  const onDeleteRole = useCallback(async (roleId: number) => {
    setBusy(true);
    try {
      const response = await authFetch(`${API_BASE}/auth/accounts/roles/${roleId}`, { method: "DELETE" });
      if (!response.ok && response.status !== 204) {
        await readJsonOrError<void>(response);
      }
      pushToast("Роль удалена");
      if (selectedRoleId === roleId) {
        setSelectedRoleId(null);
        setEditRoleName("");
        setEditRolePermissions(new Set<string>());
      }
      await loadBootstrap();
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Не удалось удалить роль", "error");
    } finally {
      setBusy(false);
    }
  }, [pushToast, loadBootstrap, selectedRoleId]);

  const onCreateUser = useCallback(async () => {
    const login = newUserLogin.trim();
    if (!login) {
      pushToast("Введите логин пользователя", "error");
      return;
    }
    if (newUserPassword.trim().length < 8) {
      pushToast("Пароль должен быть минимум 8 символов", "error");
      return;
    }
    if (newUserRoleId == null) {
      pushToast("Выберите роль для пользователя", "error");
      return;
    }
    setBusy(true);
    try {
      const response = await authFetch(`${API_BASE}/auth/accounts/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          login,
          password: newUserPassword,
          role_id: newUserRoleId,
          is_active: true,
        }),
      });
      await readJsonOrError<UserItem>(response);
      pushToast("Пользователь создан");
      setNewUserLogin("");
      setNewUserPassword("");
      setNewUserRoleId(null);
      await loadBootstrap();
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Не удалось создать пользователя", "error");
    } finally {
      setBusy(false);
    }
  }, [newUserLogin, newUserPassword, newUserRoleId, pushToast, loadBootstrap]);

  const onUpdateUser = useCallback(
    async (
      user: UserItem,
      updates: { login?: string; role_id?: number | null; is_active?: boolean },
      options?: { silent?: boolean }
    ) => {
      if (user.is_superuser) {
        pushToast("Параметры суперадмина менять нельзя в этом блоке", "error");
        return;
      }
      setBusy(true);
      try {
        const response = await authFetch(`${API_BASE}/auth/accounts/users/${user.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            login: (updates.login ?? user.login).trim(),
            role_id: updates.role_id ?? user.role_id,
            is_active: updates.is_active ?? user.is_active,
          }),
        });
        await readJsonOrError<UserItem>(response);
        if (!options?.silent) {
          pushToast("Пользователь обновлен");
        }
        await loadBootstrap();
      } catch (error) {
        pushToast(error instanceof Error ? error.message : "Не удалось обновить пользователя", "error");
      } finally {
        setBusy(false);
      }
    },
    [pushToast, loadBootstrap]
  );

  /** Изменён ли логин или роль пользователя относительно сохранённых. */
  const isUserDirty = useCallback((user: UserItem) => {
    const saved = savedUsersRef.current.get(user.id);
    if (!saved) {
      return false;
    }
    return saved.login !== user.login || saved.role_id !== user.role_id;
  }, []);

  const onResetUserPassword = useCallback(
    async (userId: number) => {
      const password = (passwordDraftByUserId[userId] || "").trim();
      if (password.length < 8) {
        pushToast("Новый пароль должен быть минимум 8 символов", "error");
        return;
      }
      setBusy(true);
      try {
        const response = await authFetch(`${API_BASE}/auth/accounts/users/${userId}/password`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        if (!response.ok && response.status !== 204) {
          await readJsonOrError<void>(response);
        }
        pushToast("Пароль обновлен");
        setPasswordDraftByUserId((prev) => ({ ...prev, [userId]: "" }));
      } catch (error) {
        pushToast(error instanceof Error ? error.message : "Не удалось сменить пароль", "error");
      } finally {
        setBusy(false);
      }
    },
    [passwordDraftByUserId, pushToast]
  );

  const onDeleteUser = useCallback(
    async (userId: number) => {
      setBusy(true);
      try {
        const response = await authFetch(`${API_BASE}/auth/accounts/users/${userId}`, { method: "DELETE" });
        if (!response.ok && response.status !== 204) {
          await readJsonOrError<void>(response);
        }
        pushToast("Пользователь удален");
        await loadBootstrap();
      } catch (error) {
        pushToast(error instanceof Error ? error.message : "Не удалось удалить пользователя", "error");
      } finally {
        setBusy(false);
      }
    },
    [pushToast, loadBootstrap]
  );

  if (loadingMe) {
    return <AdminSecurityAccountsSkeleton />;
  }
  if (!me?.is_superuser) {
    return <p className="muted">Управление ролями и пользователями доступно только суперадмину.</p>;
  }
  if (loadingBootstrap) {
    return <AdminSecurityAccountsSkeleton />;
  }

  return (
    <div className="admin-accounts-layout">
      <section className="admin-accounts-block">
        <div className="admin-accounts-block__head">
          <h3>Роли</h3>
          <button
            type="button"
            onClick={() => {
              resetCreateRoleDraft();
              setIsCreateRoleOpen(true);
            }}
            disabled={busy}
          >
            Создать роль
          </button>
        </div>

        <div className="admin-accounts-list">
          {bootstrap.roles.map((role) => {
            const isActive = selectedRoleId === role.id;
            return (
              <div
                key={role.id}
                className={isActive ? "admin-accounts-role admin-accounts-role--active" : "admin-accounts-role"}
              >
                <button
                  type="button"
                  className="admin-accounts-role__select"
                  onClick={() => setSelectedRoleId(role.id)}
                  disabled={busy}
                  aria-current={isActive ? "true" : undefined}
                >
                  <span className="admin-accounts-role__name">{role.name}</span>
                  <small className="admin-accounts-role__count">{(role.permissions || []).length} прав</small>
                </button>
                <button
                  type="button"
                  className="admin-accounts-role__delete"
                  onClick={() => void onDeleteRole(role.id)}
                  disabled={busy}
                  title="Удалить роль"
                  aria-label={`Удалить роль «${role.name}»`}
                >
                  <Trash2 className="icon-svg icon-svg--sm" />
                </button>
              </div>
            );
          })}
          {bootstrap.roles.length === 0 ? <div className="admin-accounts-empty" role="status">Создайте роль, чтобы настроить права доступа</div> : null}
        </div>

        {bootstrap.roles.length > 0 ? <>
        <div className="admin-accounts-form-grid">
          <label>
            <span>Название роли</span>
            <input
              value={editRoleName}
              onChange={(event) => setEditRoleName(event.target.value)}
              disabled={busy || !selectedRole}
              placeholder={selectedRole ? "" : "Выберите роль слева"}
            />
          </label>
        </div>

        <div className="admin-accounts-permissions-grid">
          {bootstrap.scopes.map((scope) => (
            <div key={scope.key} className="admin-accounts-scope">
              <p className="admin-accounts-scope__title">{SCOPE_LABELS[scope.key] || scope.key}</p>
              <div className="admin-accounts-scope__actions">
                <label className="admin-accounts-perm-check">
                  <input
                    type="checkbox"
                    checked={editRolePermissions.has(scope.read)}
                    onChange={() => toggleEditPermission(scope.read)}
                    disabled={busy || !selectedRole}
                  />
                  <span>Просмотр</span>
                </label>
                <label
                  className={editRolePermissions.has(scope.read) ? "admin-accounts-perm-check" : "admin-accounts-perm-check admin-accounts-perm-check--locked"}
                  title={editRolePermissions.has(scope.read) ? undefined : "Сначала выдайте «Просмотр» — без него редактирование недоступно"}
                >
                  <input
                    type="checkbox"
                    checked={editRolePermissions.has(scope.edit)}
                    onChange={() => toggleEditPermission(scope.edit)}
                    disabled={busy || !selectedRole || !editRolePermissions.has(scope.read)}
                  />
                  <span>Редактирование</span>
                </label>
              </div>
            </div>
          ))}
        </div>
        </> : null}
      </section>

      {isCreateRoleOpen ? (
        <AdminModal
          open
          title="Создание роли"
          onClose={closeCreateRoleModal}
          closeDisabled={busy}
          className="admin-accounts-create-modal"
          footer={
            <>
              <button type="button" onClick={closeCreateRoleModal} disabled={busy}>
                Отмена
              </button>
              <button type="button" onClick={() => void onCreateRole()} disabled={busy}>
                Создать
              </button>
            </>
          }
        >
            <label className="admin-accounts-form-grid">
              <span>Название роли</span>
              <input
                value={createRoleName}
                onChange={(event) => setCreateRoleName(event.target.value)}
                disabled={busy}
                placeholder="Название роли"
              />
            </label>
            <div className="admin-accounts-permissions-grid">
              {bootstrap.scopes.map((scope) => (
                <div key={`create-${scope.key}`} className="admin-accounts-scope">
                  <p className="admin-accounts-scope__title">{SCOPE_LABELS[scope.key] || scope.key}</p>
                  <div className="admin-accounts-scope__actions">
                    <label className="admin-accounts-perm-check">
                      <input
                        type="checkbox"
                        checked={createRolePermissions.has(scope.read)}
                        onChange={() => toggleCreatePermission(scope.read)}
                        disabled={busy}
                      />
                      <span>Просмотр</span>
                    </label>
                    <label
                      className={createRolePermissions.has(scope.read) ? "admin-accounts-perm-check" : "admin-accounts-perm-check admin-accounts-perm-check--locked"}
                      title={createRolePermissions.has(scope.read) ? undefined : "Сначала выдайте «Просмотр» — без него редактирование недоступно"}
                    >
                      <input
                        type="checkbox"
                        checked={createRolePermissions.has(scope.edit)}
                        onChange={() => toggleCreatePermission(scope.edit)}
                        disabled={busy || !createRolePermissions.has(scope.read)}
                      />
                      <span>Редактирование</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
        </AdminModal>
      ) : null}

      <section className="admin-accounts-block">
        <div className="admin-accounts-block__head">
          <h3>Пользователи</h3>
        </div>

        <form
          className="admin-accounts-user-create-form"
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            void onCreateUser();
          }}
        >
          <div className="admin-accounts-form-grid admin-accounts-form-grid--users">
            <label>
              <span>Логин</span>
              <input value={newUserLogin} onChange={(event) => setNewUserLogin(event.target.value)} disabled={busy} autoComplete="username" />
            </label>
            <label>
              <span>Пароль</span>
              <input
                type="password"
                value={newUserPassword}
                onChange={(event) => setNewUserPassword(event.target.value)}
                disabled={busy}
                autoComplete="new-password"
              />
            </label>
            <label>
              <span>Роль</span>
              <select
                value={newUserRoleId == null ? "" : String(newUserRoleId)}
                onChange={(event) => setNewUserRoleId(event.target.value ? Number(event.target.value) : null)}
                disabled={busy}
              >
                <option value="">Выберите роль</option>
                {bootstrap.roles.map((role) => (
                  <option key={role.id} value={String(role.id)}>
                    {role.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="admin-accounts-btn--compact admin-accounts-user-create-submit" disabled={busy}>
              Создать пользователя
            </button>
          </div>
        </form>

        <div className="admin-accounts-users-table-wrap">
          <table className="products-table admin-accounts-users-table">
            <thead>
              <tr>
                <th>Логин</th>
                <th>Пароль</th>
                <th>Роль</th>
                <th>Активен</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {bootstrap.users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <input
                      value={user.login}
                      disabled={busy || user.is_superuser}
                      onChange={(event) => {
                        const next = event.target.value;
                        setBootstrap((prev) => ({
                          ...prev,
                          users: prev.users.map((row) => (row.id === user.id ? { ...row, login: next } : row)),
                        }));
                      }}
                    />
                  </td>
                  <td>
                    <form
                      className="admin-accounts-password-row"
                      onSubmit={(event: FormEvent<HTMLFormElement>) => {
                        event.preventDefault();
                        void onResetUserPassword(user.id);
                      }}
                    >
                      <input
                        type="text"
                        value={user.login}
                        readOnly
                        autoComplete="username"
                        tabIndex={-1}
                        aria-hidden="true"
                        style={{ position: "absolute", opacity: 0, pointerEvents: "none", width: 0, height: 0 }}
                      />
                      <input
                        type="password"
                        value={passwordDraftByUserId[user.id] || ""}
                        onChange={(event) => setPasswordDraftByUserId((prev) => ({ ...prev, [user.id]: event.target.value }))}
                        disabled={busy || user.is_superuser}
                        placeholder="Новый пароль"
                        autoComplete="new-password"
                      />
                      <button
                        type="submit"
                        disabled={busy || user.is_superuser || !(passwordDraftByUserId[user.id] || "").trim()}
                      >
                        Сменить
                      </button>
                    </form>
                  </td>
                  <td>
                    <select
                      value={user.role_id == null ? "" : String(user.role_id)}
                      disabled={busy || user.is_superuser}
                      onChange={(event) => {
                        const nextRoleId = event.target.value ? Number(event.target.value) : null;
                        setBootstrap((prev) => ({
                          ...prev,
                          users: prev.users.map((row) =>
                            row.id === user.id
                              ? {
                                  ...row,
                                  role_id: nextRoleId,
                                  role_name: prev.roles.find((role) => role.id === nextRoleId)?.name ?? null,
                                }
                              : row
                          ),
                        }));
                      }}
                    >
                      <option value="">Без роли</option>
                      {bootstrap.roles.map((role) => (
                        <option key={role.id} value={String(role.id)}>
                          {role.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="admin-accounts-users-table__toggle-cell">
                    <ToggleSwitch
                      checked={Boolean(user.is_active)}
                      disabled={busy || user.is_superuser}
                      onChange={(checked) => {
                        setBootstrap((prev) => ({
                          ...prev,
                          users: prev.users.map((row) => (row.id === user.id ? { ...row, is_active: checked } : row)),
                        }));
                        void onUpdateUser(user, { is_active: checked }, { silent: true });
                      }}
                      ariaLabel={user.is_active ? "Пользователь активен" : "Пользователь отключён"}
                      title={
                        user.is_superuser
                          ? "Суперадмина нельзя отключить"
                          : user.is_active
                            ? "Пользователь активен"
                            : "Пользователь отключён"
                      }
                    />
                  </td>
                  <td>
                    <div className="admin-accounts-row-actions">
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateUser(user, {
                            login: user.login,
                            role_id: user.role_id,
                            is_active: user.is_active,
                          })
                        }
                        disabled={busy || user.is_superuser || !isUserDirty(user)}
                      >
                        Сохранить
                      </button>
                      <button
                        type="button"
                        className="topbar-cta--danger"
                        onClick={() => void onDeleteUser(user.id)}
                        disabled={busy || user.is_superuser}
                      >
                        Удалить
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {bootstrap.users.length === 0 ? <p className="muted">Пользователей пока нет.</p> : null}
        </div>
      </section>

    </div>
  );
}
