import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useI18n } from "../i18n/I18nProvider";

type Sample = {
  id: string;
  designId: string | null;
  qty: number;
  unitPriceUsd: number;
  amountUsd: number;
  payCurrency: string;
  fxRate: number;
  amountPayCurrency: number;
  paymentStatus: string;
  createdAt: string;
};

type Design = {
  id: string;
  styleName: string;
  clientStyleNo: string | null;
};

export function SamplesPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [samples, setSamples] = useState<Sample[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [designId, setDesignId] = useState("");
  const [error, setError] = useState("");
  const [size, setSize] = useState("M");
  const [color, setColor] = useState("");
  const [qty, setQty] = useState(1);
  const [payCurrency, setPayCurrency] = useState("USD");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const data = await api<{ samples: Sample[] }>("/samples");
      setSamples(data.samples);
      const packs = await api<{ designs: Design[] }>("/designs");
      setDesigns(packs.designs);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.failedLoad"));
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/samples", {
        method: "POST",
        body: JSON.stringify({
          designId: designId || null,
          payCurrency,
          lines: [{ size, color, qty }],
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.createFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function markPaid(id: string) {
    if (user?.role !== "admin") return;
    try {
      await api(`/samples/${id}/payment-status`, {
        method: "PATCH",
        body: JSON.stringify({ paymentStatus: "paid", internalNote: "Marked paid in admin UI" }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.updateFailed"));
    }
  }

  return (
    <section>
      <h1 className="page-title">{t("samples.title")}</h1>
      <p className="page-sub">{t("samples.sub")}</p>

      <div className="panel stack" style={{ marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{t("samples.new")}</h2>
        <form className="stack" onSubmit={(e) => void onCreate(e)}>
          <label>
            {t("samples.bindDesign")}
            <select value={designId} onChange={(e) => setDesignId(e.target.value)}>
              <option value="">{t("samples.noDesign")}</option>
              {designs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.styleName}
                  {d.clientStyleNo ? ` · ${d.clientStyleNo}` : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="grid-2">
            <label>
              {t("samples.size")}
              <input value={size} onChange={(e) => setSize(e.target.value)} required />
            </label>
            <label>
              {t("samples.color")}
              <input value={color} onChange={(e) => setColor(e.target.value)} />
            </label>
            <label>
              {t("samples.qty")}
              <input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                required
              />
            </label>
            <label>
              {t("samples.payCurrency")}
              <select value={payCurrency} onChange={(e) => setPayCurrency(e.target.value)}>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </label>
          </div>
          <p className="muted">
            {t("samples.estUsd", { amount: (qty * 45).toFixed(2) })}
          </p>
          {error && <p className="error">{error}</p>}
          <button className="btn" type="submit" disabled={busy}>
            {busy ? t("samples.creating") : t("samples.create")}
          </button>
        </form>
      </div>

      <div className="panel">
        {samples.length === 0 ? (
          <div className="empty">{t("samples.empty")}</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>{t("samples.colQty")}</th>
                <th>{t("samples.colUsd")}</th>
                <th>{t("samples.colPay")}</th>
                <th>{t("samples.colFx")}</th>
                <th>{t("samples.colDesign")}</th>
                <th>{t("samples.colPayment")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {samples.map((s) => (
                <tr key={s.id}>
                  <td>{s.qty}</td>
                  <td>${s.amountUsd.toFixed(2)}</td>
                  <td>
                    {s.amountPayCurrency.toFixed(2)} {s.payCurrency}
                  </td>
                  <td className="muted">{s.fxRate}</td>
                  <td className="muted">
                    {s.designId
                      ? (designs.find((d) => d.id === s.designId)?.styleName ?? t("samples.linked"))
                      : t("samples.unbound")}
                  </td>
                  <td>
                    <span className="badge">{s.paymentStatus}</span>
                  </td>
                  <td>
                    {user?.role === "admin" && s.paymentStatus !== "paid" && (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => void markPaid(s.id)}
                      >
                        {t("samples.markPaid")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
