import { useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";
import { useI18n } from "../i18n/I18nProvider";

type Bank = {
  id: string;
  accountName: string;
  bankName: string;
  accountNumber: string;
  swiftBic: string | null;
  bankAddress: string | null;
  currency: string;
  notes: string | null;
};

const FALLBACK_NCP = "https://www.paypal.com/ncp/payment/3A9X9NNSMGH6A";

export function PaymentInfoPage() {
  const { t } = useI18n();
  const [banks, setBanks] = useState<Bank[]>([]);
  const [paypalNcpLink, setPaypalNcpLink] = useState(FALLBACK_NCP);
  const [amount, setAmount] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const data = await api<{
          bankAccounts: Bank[];
          paypalNcpLink?: string;
        }>("/payments/bank-accounts");
        setBanks(data.bankAccounts);
        if (data.paypalNcpLink) setPaypalNcpLink(data.paypalNcpLink);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t("common.failedLoad"));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openPaypal() {
    const amt = amount.trim();
    if (amt) {
      try {
        void navigator.clipboard.writeText(amt);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
      } catch {
        /* ignore */
      }
    }
    window.open(paypalNcpLink, "_blank", "noopener,noreferrer");
  }

  return (
    <section>
      <h1 className="page-title">{t("bank.title")}</h1>
      <p className="page-sub">{t("bank.sub")}</p>
      {error && <p className="error">{error}</p>}

      <div className="panel stack" style={{ marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: "1.15rem" }}>{t("bank.paypalTitle")}</h2>
        <p className="muted" style={{ margin: 0 }}>
          {t("bank.paypalHint")}
        </p>
        <label>
          {t("bank.paypalAmount")}
          <input
            type="number"
            min="0.01"
            step="0.01"
            placeholder="e.g. 450.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        {copied && <p className="muted">{t("bank.amountCopied")}</p>}
        <div className="row">
          <button type="button" className="btn" onClick={openPaypal}>
            {t("bank.payPaypal")}
          </button>
          <a
            className="btn secondary"
            href={paypalNcpLink}
            target="_blank"
            rel="noreferrer"
          >
            {t("bank.openLink")}
          </a>
        </div>
        <p className="muted" style={{ wordBreak: "break-all", fontSize: "0.85rem" }}>
          {paypalNcpLink}
        </p>
      </div>

      <h2 style={{ fontSize: "1.15rem", marginBottom: 12 }}>{t("bank.wireTitle")}</h2>
      {banks.length === 0 ? (
        <div className="panel empty">{t("bank.empty")}</div>
      ) : (
        <div className="stack">
          {banks.map((b) => (
            <div key={b.id} className="panel stack">
              <strong>
                {b.currency} · {b.bankName}
              </strong>
              <div>
                {t("bank.accountName")}: {b.accountName}
              </div>
              <div>
                {t("bank.accountNumber")}: {b.accountNumber}
              </div>
              {b.swiftBic && (
                <div>
                  {t("bank.swift")}: {b.swiftBic}
                </div>
              )}
              {b.bankAddress && (
                <div>
                  {t("bank.address")}: {b.bankAddress}
                </div>
              )}
              {b.notes && <div className="muted">{b.notes}</div>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
