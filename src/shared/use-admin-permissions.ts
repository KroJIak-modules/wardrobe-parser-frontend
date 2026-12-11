import { useEffect, useState } from "react";
import { getAdminMeCached, type AdminMePayload } from "./admin-auth";
import { canEditAdminScope, canReadAdminScope, type AdminScopeKey } from "./admin-permission-scopes";

export type AdminPermissions = {
  /** Права ещё не загружены: до их получения элементы управления не рисуем. */
  ready: boolean;
  admin: AdminMePayload | null;
  canRead: (key: AdminScopeKey) => boolean;
  canEdit: (key: AdminScopeKey) => boolean;
};

/**
 * Права администратора. Пока они не получены, `ready` = false: элементы
 * управления не должны появляться на микросекунду и исчезать потом.
 */
export function useAdminPermissions(): AdminPermissions {
  const [admin, setAdmin] = useState<AdminMePayload | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const payload = await getAdminMeCached();
        if (!alive) {
          return;
        }
        setAdmin(payload);
      } finally {
        if (alive) {
          setReady(true);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return {
    ready,
    admin,
    canRead: (key) => canReadAdminScope(admin, key),
    canEdit: (key) => canEditAdminScope(admin, key),
  };
}
