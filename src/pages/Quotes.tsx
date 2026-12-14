import { Fragment, useEffect, useMemo, useState, type FormEvent } from "react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useI18n } from "../i18n/I18nProvider";

type Quote = {
  id: string;
  quoteNo: string;
  customerId: string;
  designId: string | null;
  status: string;
  currency: string;
  notes: string | null;
  createdAt: string;
  acceptedAt: string | null;
};

type QuoteLine = {
  id: string;
  description: string;
  qty: number;
  unit: string;
  unitPrice: number;
};

type Design = {
  id: string;
  styleName: string;
  clientStyleNo: string | null;
  customerId: string;
};

type Customer = {
  id: string;
  email: string;
  companyName: string | null;
  role: string;
};

type DraftLine = {
  key: string;
  description: string;
  qty: string;
  unit: string;
  unitPrice: string;
};

function newLine(): DraftLine {
  return {
    key: crypto.randomUUID(),
    description: "",
    qty: "1",
    unit: "pcs",
    unitPrice: "",
  };
}

export function QuotesPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const isAdmin = user?.role === "admin";

  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [linesById, setLinesById] = useState<Record<string, QuoteLine[]>>({});

  const [customerId, setCustomerId] = useState("");
  const [designId, setDesignId] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [notes, setNotes] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [publish, setPublish] = useState(true);
  const [lines, setLines] = useState<DraftLine[]>([newLine()]);

  const customerDesigns = useMemo(
    () => (customerId ? designs.filter((d) => d.customerId === customerId) : designs),
    [designs, customerId],
  );

  const draftTotal = useMemo(
    () =>
      lines.reduce((sum, line) => {
        const qty = Number(line.qty) || 0;
        const price = Number(line.unitPrice) || 0;
        return sum + qty * price;
      }, 0),
    [lines],
  );

  async function load() {
    const data = await api<{ quotes: Quote[] }>("/quotes");
    setQuotes(data.quotes);
    const packs = await api<{ designs: Design[] }>("/designs");
    setDesigns(packs.designs);
    if (isAdmin) {
      const cust = await api<{ customers: Customer[] }>("/admin/customers");
      const list = cust.customers.filter((c) => c.role === "customer" || c.role === "admin");
      setCustomers(list);
      setCustomerId((id) => id || list.find((c) => c.role === "customer")?.id || list[0]?.id || "");
    }
  }

  useEffect(() => {
    void load().catch((err: unknown) => {
      setError(err instanceof ApiError ? err.message : t("common.failedLoad"));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function accept(id: string) {
    setMsg("");
    setError("");
    try {
      await api(`/quotes/${id}/accept`, { method: "POST", body: "{}" });
      setMsg(t("quotes.acceptOk"));
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("quotes.acceptFailed"));
    }
  }

  async function openDetail(id: string) {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    if (linesById[id]) return;
    try {
      const data = await api<{ lines: QuoteLine[] }>(`/quotes/${id}`);
      setLinesById((prev) => ({ ...prev, [id]: data.lines }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.failedLoad"));
    }
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const payloadLines = lines
        .filter((l) => l.description.trim())
        .map((l) => ({
          description: l.description.trim(),
          qty: Number(l.qty) || 1,
          unit: l.unit || "pcs",
          unitPrice: Number(l.unitPrice) || 0,
        }));
      if (payloadLines.length === 0) {
        setError(t("quotes.needLine"));
        return;
      }
      await api("/quotes", {
        method: "POST",
        body: JSON.stringify({
          customerId,
          designId: designId || null,
          currency,
          notes: notes || undefined,
          paymentTerms: paymentTerms || undefined,
          publish,
          lines: payloadLines,
        }),
      });
      setNotes("");
      setPaymentTerms("");
      setDesignId("");
      setLines([newLine()]);
      setMsg(t("quotes.created"));
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.createFailed"));
    } finally {
      setBusy(false);
    }
  }

  function designLabel(id: string | null) {
    if (!id) return t("quotes.unbound");
    const d = designs.find((x) => x.id === id);
    return d ? d.styleName : t("quotes.linked");
  }

  return (
    <section>
      <h1 className="page-title">{t("quotes.title")}</h1>
      <p className="page-sub">{t("quotes.sub")}</p>
      {msg && <p className="muted">{msg}</p>}
      {error && <p className="error">{error}</p>}

      {isAdmin && (
        <div className="panel stack" style={{ marginBottom: 24 }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{t("quotes.new")}</h2>
          <form className="stack" onSubmit={(e) => void onCreate(e)}>
            <div className="grid-2">
              <label>
                {t("quotes.customer")}
                <select
                  required
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value);
                    setDesignId("");
                  }}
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
                {t("quotes.design")}
                <select value={designId} onChange={(e) => setDesignId(e.target.value)}>
                  <option value="">{t("quotes.noDesign")}</option>
                  {customerDesigns.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.styleName}
                      {d.clientStyleNo ? ` · ${d.clientStyleNo}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("quotes.colCurrency")}
                <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="CNY">CNY</option>
                </select>
              </label>
              <label>
                {t("quotes.paymentTerms")}
                <input
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  placeholder="30% deposit / 70% before ship"
                />
              </label>
            </div>
            <label>
              {t("quotes.notes")}
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>

            {lines.map((line, idx) => (
              <div key={line.key} className="grid-2">
                <label>
                  {t("quotes.lineDesc")} #{idx + 1}
                  <input
                    required
                    value={line.description}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l) =>
                          l.key === line.key ? { ...l, description: e.target.value } : l,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  {t("quotes.lineQty")}
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={line.qty}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l) => (l.key === line.key ? { ...l, qty: e.target.value } : l)),
                      )
                    }
                  />
                </label>
                <label>
                  {t("quotes.lineUnit")}
                  <input
                    value={line.unit}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l) => (l.key === line.key ? { ...l, unit: e.target.value } : l)),
                      )
                    }
                  />
                </label>
                <label>
                  {t("quotes.linePrice")}
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={line.unitPrice}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l) =>
                          l.key === line.key ? { ...l, unitPrice: e.target.value } : l,
                        ),
                      )
                    }
                  />
                </label>
                {lines.length > 1 && (
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                  >
                    {t("quotes.removeLine")}
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              className="btn secondary"
              onClick={() => setLines((prev) => [...prev, newLine()])}
            >
              {t("quotes.addLine")}
            </button>
            <p className="muted">
              {t("quotes.estTotal", { amount: draftTotal.toFixed(2), currency })}
            </p>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={publish}
                onChange={(e) => setPublish(e.target.checked)}
              />
              {t("quotes.publishNow")}
            </label>
            <button className="btn" type="submit" disabled={busy || !customerId}>
              {busy ? t("quotes.creating") : t("quotes.create")}
            </button>
          </form>
        </div>
      )}

      <div className="panel">
        {quotes.length === 0 ? (
          <div className="empty">{t("quotes.empty")}</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>{t("quotes.colNo")}</th>
                <th>{t("quotes.colStatus")}</th>
                <th>{t("quotes.colDesign")}</th>
                <th>{t("quotes.colCurrency")}</th>
                <th>{t("common.created")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {quotes.map((q) => (
                <Fragment key={q.id}>
                  <tr>
                    <td>
                      <strong>{q.quoteNo}</strong>
                    </td>
                    <td>
                      <span className="badge">{q.status}</span>
                    </td>
                    <td className="muted">{designLabel(q.designId)}</td>
                    <td>{q.currency}</td>
                    <td className="muted">{q.createdAt.slice(0, 10)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => void openDetail(q.id)}
                      >
                        {expandedId === q.id ? t("quotes.hide") : t("quotes.view")}
                      </button>{" "}
                      {q.status === "sent" && (
                        <button type="button" className="btn" onClick={() => void accept(q.id)}>
                          {t("quotes.accept")}
                        </button>
                      )}
                      {q.status === "accepted" && (
                        <span className="muted">
                          {t("quotes.accepted", { date: q.acceptedAt?.slice(0, 10) ?? "" })}
                        </span>
                      )}
                    </td>
                  </tr>
                  {expandedId === q.id && (
                    <tr>
                      <td colSpan={6}>
                        {(linesById[q.id] ?? []).length === 0 ? (
                          <p className="muted">{t("quotes.noLines")}</p>
                        ) : (
                          <table className="table">
                            <thead>
                              <tr>
                                <th>{t("quotes.lineDesc")}</th>
                                <th>{t("quotes.lineQty")}</th>
                                <th>{t("quotes.lineUnit")}</th>
                                <th>{t("quotes.linePrice")}</th>
                                <th>{t("quotes.lineAmount")}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(linesById[q.id] ?? []).map((line) => (
                                <tr key={line.id}>
                                  <td>{line.description}</td>
                                  <td>{line.qty}</td>
                                  <td>{line.unit}</td>
                                  <td>{line.unitPrice.toFixed(2)}</td>
                                  <td>{(line.qty * line.unitPrice).toFixed(2)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
