import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, RefreshCw } from "lucide-react";
import { clearAdminSessionHints, getAdminMeCached, logoutAdminSession } from "../shared/admin-auth";
import { EmptyState } from "../shared/empty-state";
import { IconLock } from "../shared/mono-icons";
import { AdminTopbar } from "./admin-topbar";

/**
 * Экран для пользователя, у которого нет ни одного раздела панели.
 * Показываем его внутри обычной шапки, чтобы человек мог выйти и зайти
 * другой учётной записью, и предлагаем перепроверить права: их могли
 * выдать только что.
 */
export function AdminNoAccessState() {
  const navigate = useNavigate();

  const recheckPermissions = useCallback(() => {
    clearAdminSessionHints();
    void (async () => {
      await getAdminMeCached(true);
      window.location.reload();
    })();
  }, []);

  const signOut = useCallback(() => {
    void (async () => {
      await logoutAdminSession();
      navigate("/login", { replace: true });
    })();
  }, [navigate]);

  return (
    <div className="shell">
      <AdminTopbar onLogout={signOut} onOpenMobileMenu={() => undefined} />
      <main className="container container--admin">
        <section className="section admin">
          <div className="admin-no-access">
            <EmptyState
              icon={<IconLock className="icon-svg empty-state__icon" />}
              title="Доступ к панели управления не выдан"
              subtitle="У вашей учётной записи нет ни одного раздела панели."
              action={
                <div className="admin-no-access__actions">
                  <button type="button" className="btn btn-outline" onClick={recheckPermissions}>
                    <RefreshCw size={16} aria-hidden="true" />
                    Проверить права снова
                  </button>
                  <button type="button" className="btn btn-outline" onClick={signOut}>
                    <LogOut size={16} aria-hidden="true" />
                    Выйти
                  </button>
                </div>
              }
            />
          </div>
        </section>
      </main>
    </div>
  );
}
