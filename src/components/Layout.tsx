import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useI18n } from "../i18n/I18nProvider";
import { LanguageToggle } from "./LanguageToggle";

export function Layout() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const isAdmin = user?.role === "admin";

  return (
    <div className="app-shell">
      <header className="topnav">
        <NavLink to="/" className="brand">
          Routy
        </NavLink>
        <nav className="nav-links">
          {user ? (
            <>
              <NavLink to="/dashboard">{t("nav.dashboard")}</NavLink>
              <NavLink to="/designs">{t("nav.designs")}</NavLink>
              <NavLink to="/samples">{t("nav.samples")}</NavLink>
              <NavLink to="/quotes">{t("nav.quotes")}</NavLink>
              <NavLink to="/orders">{t("nav.orders")}</NavLink>
              <NavLink to="/shipments">{t("nav.shipments")}</NavLink>
              <NavLink to="/payments">{t("nav.payments")}</NavLink>
              <NavLink to="/payment-info">{t("nav.bankInfo")}</NavLink>
              {isAdmin && <NavLink to="/admin">{t("nav.admin")}</NavLink>}
              <button type="button" className="btn ghost" onClick={() => void logout()}>
                {t("nav.logout")}
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login">{t("nav.login")}</NavLink>
              <NavLink to="/register">{t("nav.register")}</NavLink>
            </>
          )}
          <LanguageToggle />
        </nav>
      </header>
      <Outlet />
    </div>
  );
}
