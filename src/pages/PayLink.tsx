import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { useI18n } from "../i18n/I18nProvider";

type Payment = {
  token: string;
  description: string | null;
  amount: number;
  currency: string;
  amountUsd: number | null;
  fxRate: number | null;
  status: string;
};

export function PayLinkPage() {
  const { token } = useParams();
  const { t } = useI18n();
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    void (async () => {
      try {
        const data = await api<{ payment: Payment }>(`/payments/link/${token}`);
        setPayment(data.payment);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t("pay.linkMissing"));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <section className="auth-wrap">
      <h1 className="page-title">{t("pay.title")}</h1>
      <p className="page-sub">{t("pay.sub")}</p>
      {error && <p className="error">{error}</p>}
      {payment && (
        <div className="panel stack">
          <div>
            <span className="badge">{payment.status}</span>
          </div>
          {payment.description && <p>{payment.description}</p>}
          <p style={{ fontSize: "1.5rem", margin: 0 }}>
            <strong>
              {payment.amount.toFixed(2)} {payment.currency}
            </strong>
          </p>
          {payment.amountUsd != null && payment.currency !== "USD" && (
            <p className="muted">
              {t("pay.usdRef", {
                amount: payment.amountUsd.toFixed(2),
                rate: payment.fxRate ?? "",
              })}
            </p>
          )}
          <button
            type="button"
            className="btn"
            disabled={payment.status !== "pending"}
            onClick={() => {
              alert(t("pay.paypalSoon"));
            }}
          >
            {t("pay.paypal")}
          </button>
        </div>
      )}
    </section>
  );
}
