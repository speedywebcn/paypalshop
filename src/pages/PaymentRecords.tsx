import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useI18n } from "../i18n/I18nProvider";

type Customer = {
  id: string;
  email: string;
  companyName: string | null;
  role: string;
};

type PaymentRecord = {
  id: string;
  customerId: string;
  customerEmail: string | null;
  customerCompany: string | null;
  method: string;
  payee: string;
  description: string;
  amount: number;
  currency: string;
  paidAt: string;
  sampleOrderId: string | null;
  productionOrderId: string | null;
  installmentId: string | null;
  status: string;
  voidReason: string | null;
  internalNote: string | null;
  createdAt: string;
};

const METHODS = ["paypal", "alipay", "wechat", "bank_wire", "cash", "other"] as const;

function todayLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function PaymentRecordsPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const isAdmin = user?.role === "admin";

  const [records, setRecords] = useState<PaymentRecord[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filterCustomerId, setFilterCustomerId] = useState("");
  const [showVoided, setShowVoided] = useState(false);

  const [form, setForm] = useState({
    customerId: "",
    method: "bank_wire",
    payee: "Routy",
    description: "",
    amount: "",
    currency: "USD",
    paidAt: todayLocal(),
    sampleOrderId: "",
    productionOrderId: "",
    installmentId: "",
    internalNote: "",
    syncBusinessStatus: false,
  });

  async function load() {
    try {
      const qs =
        isAdmin && filterCustomerId
          ? `?customerId=${encodeURIComponent(filterCustomerId)}`
          : "";
      const data = await api<{ records: PaymentRecord[] }>(`/payment-records${qs}`);
      setRecords(data.records);
      if (isAdmin) {
        const cust = await api<{ customers: Customer[] }>("/admin/customers");
        const list = cust.customers.filter(
          (c) => c.role === "customer" || c.role === "admin",
        );
        setCustomers(list);
        setForm((f) => ({
          ...f,
          customerId: f.customerId || list.find((c) => c.role === "customer")?.id || list[0]?.id || "",
        }));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.failedLoad"));
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterCustomerId]);

  const visible = useMemo(
    () =>
      isAdmin
        ? showVoided
          ? records
          : records.filter((r) => r.status !== "void")
        : records,
    [records, isAdmin, showVoided],
  );

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setBusy(true);
    setError("");
    try {
      await api("/payment-records", {
        method: "POST",
        body: JSON.stringify({
          customerId: form.customerId,
          method: form.method,
          payee: form.payee,
          description: form.description,
          amount: Number(form.amount),
          currency: form.currency,
          paidAt: form.paidAt,
          sampleOrderId: form.sampleOrderId.trim() || null,
          productionOrderId: form.productionOrderId.trim() || null,
          installmentId: form.installmentId.trim() || null,
          internalNote: form.internalNote.trim() || null,
          syncBusinessStatus: form.syncBusinessStatus,
        }),
      });
      setForm((f) => ({
        ...f,
        description: "",
        amount: "",
        sampleOrderId: "",
        productionOrderId: "",
        installmentId: "",
        internalNote: "",
        paidAt: todayLocal(),
        syncBusinessStatus: false,
      }));
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.createFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function voidRecord(id: string) {
    if (!isAdmin) return;
    const reason = window.prompt(t("payments.voidPrompt")) ?? "";
    setBusy(true);
    setError("");
    try {
      await api(`/payment-records/${id}/void`, {
        method: "PATCH",
        body: JSON.stringify({ reason: reason.trim() || undefined }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.updateFailed"));
    } finally {
      setBusy(false);
    }
  }

  function methodLabel(method: string) {
    switch (method) {
      case "paypal":
        return t("payments.method.paypal");
      case "alipay":
        return t("payments.method.alipay");
      case "wechat":
        return t("payments.method.wechat");
      case "bank_wire":
        return t("payments.method.bank_wire");
      case "cash":
        return t("payments.method.cash");
      case "other":
        return t("payments.method.other");
      default:
        return method;
    }
  }

  return (
    <section>
      <h1 className="page-title">{t("payments.title")}</h1>
      <p className="page-sub">
        {isAdmin ? t("payments.subAdmin") : t("payments.subCustomer")}
      </p>
      {error && <p className="error">{error}</p>}

      {isAdmin && (
        <div className="panel stack" style={{ marginBottom: 24 }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{t("payments.new")}</h2>
          <form className="stack" onSubmit={(e) => void onCreate(e)}>
            <div className="grid-2">
              <label>
                {t("payments.customer")}
                <select
                  required
                  value={form.customerId}
                  onChange={(e) => setForm({ ...form, customerId: e.target.value })}
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.email}
                      {c.companyName ? ` · ${c.companyName}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("payments.method")}
                <select
                  required
                  value={form.method}
                  onChange={(e) => setForm({ ...form, method: e.target.value })}
                >
                  {METHODS.map((m) => (
                    <option key={m} value={m}>
                      {methodLabel(m)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("payments.payee")}
                <input
                  required
                  value={form.payee}
                  onChange={(e) => setForm({ ...form, payee: e.target.value })}
                />
              </label>
              <label>
                {t("payments.paidAt")}
                <input
                  required
                  type="date"
                  value={form.paidAt}
                  onChange={(e) => setForm({ ...form, paidAt: e.target.value })}
                />
              </label>
              <label>
                {t("payments.amount")}
                <input
                  required
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </label>
              <label>
                {t("common.currency")}
                <select
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                >
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="CNY">CNY</option>
                </select>
              </label>
            </div>
            <label>
              {t("payments.description")}
              <input
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder={t("payments.descriptionHint")}
              />
            </label>
            <div className="grid-2">
              <label>
                {t("payments.sampleOrderId")}
                <input
                  value={form.sampleOrderId}
                  onChange={(e) => setForm({ ...form, sampleOrderId: e.target.value })}
                  placeholder="optional"
                />
              </label>
              <label>
                {t("payments.productionOrderId")}
                <input
                  value={form.productionOrderId}
                  onChange={(e) =>
                    setForm({ ...form, productionOrderId: e.target.value })
                  }
                  placeholder="optional"
                />
              </label>
              <label>
                {t("payments.installmentId")}
                <input
                  value={form.installmentId}
                  onChange={(e) => setForm({ ...form, installmentId: e.target.value })}
                  placeholder="optional"
                />
              </label>
              <label>
                {t("payments.internalNote")}
                <input
                  value={form.internalNote}
                  onChange={(e) => setForm({ ...form, internalNote: e.target.value })}
                />
              </label>
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={form.syncBusinessStatus}
                onChange={(e) =>
                  setForm({ ...form, syncBusinessStatus: e.target.checked })
                }
              />
              {t("payments.syncBusiness")}
            </label>
            <button className="btn" type="submit" disabled={busy || !form.customerId}>
              {busy ? t("payments.saving") : t("payments.save")}
            </button>
          </form>
        </div>
      )}

      {isAdmin && (
        <div
          className="panel"
          style={{
            marginBottom: 16,
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            alignItems: "end",
          }}
        >
          <label style={{ margin: 0, flex: "1 1 220px" }}>
            {t("payments.filterCustomer")}
            <select
              value={filterCustomerId}
              onChange={(e) => setFilterCustomerId(e.target.value)}
            >
              <option value="">{t("payments.allCustomers")}</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.email}
                  {c.companyName ? ` · ${c.companyName}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
            <input
              type="checkbox"
              checked={showVoided}
              onChange={(e) => setShowVoided(e.target.checked)}
            />
            {t("payments.showVoided")}
          </label>
        </div>
      )}

      <div className="panel">
        {visible.length === 0 ? (
          <div className="empty">{t("payments.empty")}</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>{t("payments.paidAt")}</th>
                {isAdmin && <th>{t("payments.customer")}</th>}
                <th>{t("payments.method")}</th>
                <th>{t("payments.payee")}</th>
                <th>{t("payments.description")}</th>
                <th>{t("payments.amount")}</th>
                <th>{t("common.status")}</th>
                {isAdmin && <th />}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id}>
                  <td>{r.paidAt.slice(0, 10)}</td>
                  {isAdmin && (
                    <td>
                      {r.customerEmail || r.customerId}
                      {r.customerCompany ? (
                        <div className="muted">{r.customerCompany}</div>
                      ) : null}
                    </td>
                  )}
                  <td>{methodLabel(r.method)}</td>
                  <td>{r.payee}</td>
                  <td>{r.description}</td>
                  <td>
                    {r.amount.toFixed(2)} {r.currency}
                  </td>
                  <td>
                    <span className="badge">{r.status}</span>
                  </td>
                  {isAdmin && (
                    <td>
                      {r.status !== "void" && (
                        <button
                          type="button"
                          className="btn secondary"
                          disabled={busy}
                          onClick={() => void voidRecord(r.id)}
                        >
                          {t("payments.void")}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
