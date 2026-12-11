import { SiteHeader } from "../shared/site-header";
import { useAdminPermissions } from "../shared/use-admin-permissions";
import { firstAccessibleAdminTab } from "./admin-constants";
import { LogOut, Menu } from "lucide-react";

type AdminTopbarProps = {
  onLogout: () => void;
  onOpenMobileMenu: () => void;
};

export function AdminTopbar({ onLogout, onOpenMobileMenu }: AdminTopbarProps) {
  const permissions = useAdminPermissions();
  const canOpenShowcase = permissions.canRead("control.showcase");
  // Без права на витрину админки логотип ведёт в панель управления, а не на
  // витрину: человек не должен узнать, что она существует.
  const brandTo = canOpenShowcase ? "/" : (() => {
    const tab = firstAccessibleAdminTab(permissions.admin);
    return tab ? `/control/${tab}` : "/control";
  })();

  return (
    <SiteHeader
      brandTo={brandTo}
      leadingAction={
        <button type="button" className="admin-mobile-menu-trigger" aria-label="Открыть разделы панели" onClick={onOpenMobileMenu}>
          <Menu size={22} strokeWidth={2} aria-hidden="true" />
        </button>
      }
      actions={[
        // Без права «Витрина и товары — Просмотр» витрины админки нет:
        // кнопка не показывается вовсе.
        ...(canOpenShowcase ? [{ label: "Витрина", to: "/", variant: "primary" as const }] : []),
        { ariaLabel: "Выйти", icon: <LogOut size={16} />, onClick: onLogout, variant: "default" as const },
      ]}
    />
  );
}
