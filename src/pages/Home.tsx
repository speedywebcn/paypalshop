import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useI18n } from "../i18n/I18nProvider";

export function HomePage() {
  const { user } = useAuth();
  const { t } = useI18n();
  return (
    <section>
      <h1 className="page-title">{t("home.title")}</h1>
      <p className="page-sub">{t("home.sub")}</p>
      <div className="panel stack">
        <p>{t("home.body")}</p>
        <div className="row">
          {user ? (
            <Link className="btn" to="/dashboard">
              {t("home.dashboard")}
            </Link>
          ) : (
            <>
              <Link className="btn" to="/register">
                {t("home.createAccount")}
              </Link>
              <Link className="btn secondary" to="/login">
                {t("home.login")}
              </Link>
            </>
          )}
          <Link className="btn secondary" to="/payment-info">
            {t("home.bankInfo")}
          </Link>
        </div>
      </div>
    </section>
  );
}
