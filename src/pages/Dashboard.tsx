import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useI18n } from "../i18n/I18nProvider";

export function DashboardPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const name = user?.contactName || user?.companyName;
  return (
    <section>
      <h1 className="page-title">{t("dashboard.title")}</h1>
      <p className="page-sub">
        {t("dashboard.welcome")}
        {name ? `, ${name}` : ""}.
      </p>
      <div className="grid-2">
        <Link className="panel" to="/designs" style={{ textDecoration: "none", color: "inherit" }}>
          <strong>{t("dashboard.designs")}</strong>
          <p className="muted">{t("dashboard.designsDesc")}</p>
        </Link>
        <Link className="panel" to="/samples" style={{ textDecoration: "none", color: "inherit" }}>
          <strong>{t("dashboard.samples")}</strong>
          <p className="muted">{t("dashboard.samplesDesc")}</p>
        </Link>
        <Link className="panel" to="/quotes" style={{ textDecoration: "none", color: "inherit" }}>
          <strong>{t("dashboard.quotes")}</strong>
          <p className="muted">{t("dashboard.quotesDesc")}</p>
        </Link>
        <Link className="panel" to="/orders" style={{ textDecoration: "none", color: "inherit" }}>
          <strong>{t("dashboard.orders")}</strong>
          <p className="muted">{t("dashboard.ordersDesc")}</p>
        </Link>
        <Link className="panel" to="/shipments" style={{ textDecoration: "none", color: "inherit" }}>
          <strong>{t("dashboard.shipments")}</strong>
          <p className="muted">{t("dashboard.shipmentsDesc")}</p>
        </Link>
        <Link className="panel" to="/payments" style={{ textDecoration: "none", color: "inherit" }}>
          <strong>{t("dashboard.payments")}</strong>
          <p className="muted">{t("dashboard.paymentsDesc")}</p>
        </Link>
      </div>
    </section>
  );
}
