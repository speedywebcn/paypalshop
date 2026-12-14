import { useEffect, useState, type FormEvent } from "react";
import { api, apiUpload, ApiError } from "../../lib/api";
import { useI18n } from "../../i18n/I18nProvider";

type Customer = {
  id: string;
  email: string;
  role: string;
  status: string;
  companyName: string | null;
  contactName: string | null;
};

export function AdminPage() {
  const { t } = useI18n();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    email: "",
    password: "",
    companyName: "",
    contactName: "",
  });
  const [bank, setBank] = useState({
    accountName: "",
    bankName: "",
    accountNumber: "",
    swiftBic: "",
    currency: "USD",
  });
  const [shipment, setShipment] = useState({
    customerId: "",
    carrier: "DHL",
    trackingNo: "",
    contentSummary: "",
    productionOrderIds: "",
  });
  const [shipmentFiles, setShipmentFiles] = useState<FileList | null>(null);
  const [paypalNcpLink, setPaypalNcpLink] = useState(
    "https://www.paypal.com/ncp/payment/3A9X9NNSMGH6A",
  );
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const data = await api<{ customers: Customer[] }>("/admin/customers");
      setCustomers(data.customers);
      if (!shipment.customerId && data.customers[0]) {
        setShipment((s) => ({ ...s, customerId: data.customers[0]!.id }));
      }
      const settings = await api<{ settings: Record<string, string> }>("/admin/settings");
      if (settings.settings.paypal_ncp_link) {
        setPaypalNcpLink(settings.settings.paypal_ncp_link);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.failedLoad"));
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createCustomer(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/admin/customers", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setForm({ email: "", password: "", companyName: "", contactName: "" });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.createFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function createBank(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/admin/bank-accounts", {
        method: "POST",
        body: JSON.stringify(bank),
      });
      setBank({
        accountName: "",
        bankName: "",
        accountNumber: "",
        swiftBic: "",
        currency: "USD",
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("admin.bankFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function savePaypalLink(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/admin/settings/paypal_ncp_link", {
        method: "PUT",
        body: JSON.stringify({ value: paypalNcpLink.trim() }),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.updateFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function createShipment(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const productionOrderIds = shipment.productionOrderIds
        .split(/[,，\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const created = await api<{ shipment: { id: string; shipmentNo: string } }>(
        "/shipments",
        {
          method: "POST",
          body: JSON.stringify({
            customerId: shipment.customerId,
            carrier: shipment.carrier,
            trackingNo: shipment.trackingNo || undefined,
            contentSummary: shipment.contentSummary || undefined,
            productionOrderIds:
              productionOrderIds.length > 0 ? productionOrderIds : undefined,
            status: "shipped",
          }),
        },
      );
      if (shipmentFiles && shipmentFiles.length > 0) {
        const fd = new FormData();
        for (const f of Array.from(shipmentFiles)) fd.append("file", f);
        await apiUpload(`/shipments/${created.shipment.id}/attachments`, fd);
      }
      setShipment((s) => ({
        ...s,
        trackingNo: "",
        contentSummary: "",
        productionOrderIds: "",
      }));
      setShipmentFiles(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.createFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1 className="page-title">{t("admin.title")}</h1>
      <p className="page-sub">{t("admin.sub")}</p>
      {error && <p className="error">{error}</p>}

      <div className="grid-2" style={{ marginBottom: 24 }}>
        <form className="panel stack" onSubmit={(e) => void createCustomer(e)}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{t("admin.createCustomer")}</h2>
          <label>
            {t("common.email")}
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label>
            {t("admin.tempPassword")}
            <input
              required
              minLength={8}
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </label>
          <label>
            {t("common.company")}
            <input
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
            />
          </label>
          <label>
            {t("common.contact")}
            <input
              value={form.contactName}
              onChange={(e) => setForm({ ...form, contactName: e.target.value })}
            />
          </label>
          <button className="btn" type="submit" disabled={busy}>
            {t("admin.createAccount")}
          </button>
        </form>

        <form className="panel stack" onSubmit={(e) => void createBank(e)}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{t("admin.addBank")}</h2>
          <label>
            {t("admin.accountName")}
            <input
              required
              value={bank.accountName}
              onChange={(e) => setBank({ ...bank, accountName: e.target.value })}
            />
          </label>
          <label>
            {t("admin.bankName")}
            <input
              required
              value={bank.bankName}
              onChange={(e) => setBank({ ...bank, bankName: e.target.value })}
            />
          </label>
          <label>
            {t("admin.accountNumber")}
            <input
              required
              value={bank.accountNumber}
              onChange={(e) => setBank({ ...bank, accountNumber: e.target.value })}
            />
          </label>
          <label>
            {t("admin.swift")}
            <input
              value={bank.swiftBic}
              onChange={(e) => setBank({ ...bank, swiftBic: e.target.value })}
            />
          </label>
          <label>
            {t("common.currency")}
            <input
              value={bank.currency}
              onChange={(e) => setBank({ ...bank, currency: e.target.value })}
            />
          </label>
          <button className="btn" type="submit" disabled={busy}>
            {t("admin.saveBank")}
          </button>
        </form>
      </div>

      <form className="panel stack" style={{ marginBottom: 24 }} onSubmit={(e) => void savePaypalLink(e)}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{t("admin.paypalNcpTitle")}</h2>
        <p className="muted" style={{ margin: 0 }}>
          {t("admin.paypalNcpHint")}
        </p>
        <label>
          {t("admin.paypalNcpLink")}
          <input
            required
            type="url"
            value={paypalNcpLink}
            onChange={(e) => setPaypalNcpLink(e.target.value)}
          />
        </label>
        <button className="btn" type="submit" disabled={busy}>
          {t("admin.savePaypalNcp")}
        </button>
      </form>

      <form className="panel stack" style={{ marginBottom: 24 }} onSubmit={(e) => void createShipment(e)}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{t("admin.createShipment")}</h2>
        <div className="grid-2">
          <label>
            {t("admin.customer")}
            <select
              required
              value={shipment.customerId}
              onChange={(e) => setShipment({ ...shipment, customerId: e.target.value })}
            >
              {customers
                .filter((c) => c.role === "customer" || c.role === "admin")
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.email}
                    {c.companyName ? ` · ${c.companyName}` : ""}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {t("admin.carrier")}
            <input
              value={shipment.carrier}
              onChange={(e) => setShipment({ ...shipment, carrier: e.target.value })}
            />
          </label>
          <label>
            {t("admin.tracking")}
            <input
              value={shipment.trackingNo}
              onChange={(e) => setShipment({ ...shipment, trackingNo: e.target.value })}
            />
          </label>
          <label>
            {t("admin.summary")}
            <input
              value={shipment.contentSummary}
              onChange={(e) => setShipment({ ...shipment, contentSummary: e.target.value })}
            />
          </label>
          <label>
            {t("admin.productionOrderIds")}
            <input
              value={shipment.productionOrderIds}
              onChange={(e) =>
                setShipment({ ...shipment, productionOrderIds: e.target.value })
              }
              placeholder="po_…"
            />
          </label>
        </div>
        <label>
          {t("admin.shipmentFiles")}
          <input
            type="file"
            multiple
            onChange={(e) => setShipmentFiles(e.target.files)}
          />
        </label>
        <button className="btn" type="submit" disabled={busy || !shipment.customerId}>
          {t("admin.saveShipment")}
        </button>
      </form>

      <div className="panel">
        <h2 style={{ marginTop: 0, fontSize: "1.1rem" }}>{t("admin.customers")}</h2>
        <table className="table">
          <thead>
            <tr>
              <th>{t("admin.colEmail")}</th>
              <th>{t("admin.colCompany")}</th>
              <th>{t("admin.colRole")}</th>
              <th>{t("admin.colStatus")}</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id}>
                <td>{c.email}</td>
                <td>{c.companyName || c.contactName || "—"}</td>
                <td>{c.role}</td>
                <td>
                  <span className="badge">{c.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
