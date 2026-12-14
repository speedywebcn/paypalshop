import { Fragment, useEffect, useMemo, useState, type FormEvent } from "react";
import { api, apiUpload, ApiError, styleImageUrl } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useI18n } from "../i18n/I18nProvider";

type OrderRow = {
  id: string;
  orderNo: string;
  customerId: string;
  status: string;
  paymentStatus: string;
  totalAmountUsd: number | null;
  shipTo: string | null;
  targetDelivery: string | null;
  notes: string | null;
  createdAt: string;
};

type StyleImage = { id: string; filename: string; mime: string | null };

type StyleBundle = {
  id: string;
  styleName: string;
  clientStyleNo: string | null;
  colors: string[];
  sizes: string[];
  qtyMatrix: Record<string, Record<string, number>>;
  totalPcs: number;
  unitPriceUsd: number | null;
  lineAmountUsd: number | null;
  images: StyleImage[];
};

type Installment = {
  id: string;
  seq: number;
  label: string;
  percent: number | null;
  amountUsd: number;
  paymentStatus: string;
  dueDate: string | null;
};

type OrderDetail = {
  order: OrderRow;
  styles: StyleBundle[];
  installments: Installment[];
  totalPcs: number;
  goodsTotalUsd: number;
};

type DraftStyle = {
  key: string;
  styleName: string;
  clientStyleNo: string;
  colorsText: string;
  sizesText: string;
  qtyMatrix: Record<string, Record<string, number>>;
  fillValue: string;
  unitPrice: string;
};

type Customer = {
  id: string;
  email: string;
  companyName: string | null;
  role: string;
};

const ORDER_STATUSES = [
  "draft",
  "submitted",
  "confirmed",
  "in_production",
  "ready_to_ship",
  "shipped",
  "completed",
  "cancelled",
] as const;

function parseList(text: string): string[] {
  return text
    .split(/[,，\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function emptyMatrix(colors: string[], sizes: string[]): Record<string, Record<string, number>> {
  const m: Record<string, Record<string, number>> = {};
  for (const c of colors) {
    m[c] = {};
    for (const s of sizes) m[c]![s] = 0;
  }
  return m;
}

function mergeMatrix(
  prev: Record<string, Record<string, number>>,
  colors: string[],
  sizes: string[],
): Record<string, Record<string, number>> {
  const next = emptyMatrix(colors, sizes);
  for (const c of colors) {
    for (const s of sizes) {
      next[c]![s] = Number(prev[c]?.[s] ?? 0) || 0;
    }
  }
  return next;
}

function sumMatrix(matrix: Record<string, Record<string, number>>): number {
  let total = 0;
  for (const c of Object.keys(matrix)) {
    for (const s of Object.keys(matrix[c] ?? {})) {
      const q = Number(matrix[c]![s] ?? 0);
      if (Number.isFinite(q) && q > 0) total += q;
    }
  }
  return total;
}

function newDraftStyle(): DraftStyle {
  return {
    key: crypto.randomUUID(),
    styleName: "",
    clientStyleNo: "",
    colorsText: "Black, White",
    sizesText: "S, M, L, XL",
    qtyMatrix: emptyMatrix(["Black", "White"], ["S", "M", "L", "XL"]),
    fillValue: "10",
    unitPrice: "",
  };
}

export function OrdersPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const isAdmin = user?.role === "admin";

  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<OrderDetail | null>(null);

  const [customerId, setCustomerId] = useState("");
  const [shipTo, setShipTo] = useState("");
  const [targetDelivery, setTargetDelivery] = useState("");
  const [notes, setNotes] = useState("");
  const [totalAmountUsd, setTotalAmountUsd] = useState("");
  const [styles, setStyles] = useState<DraftStyle[]>([newDraftStyle()]);

  const [pricingTotal, setPricingTotal] = useState("");
  const [statusEdit, setStatusEdit] = useState("");

  const draftTotalPcs = useMemo(
    () => styles.reduce((s, st) => s + sumMatrix(st.qtyMatrix), 0),
    [styles],
  );
  const draftGoodsTotal = useMemo(
    () =>
      styles.reduce((sum, st) => {
        const pcs = sumMatrix(st.qtyMatrix);
        const price = Number(st.unitPrice);
        if (!Number.isFinite(price) || price <= 0) return sum;
        return sum + pcs * price;
      }, 0),
    [styles],
  );

  async function loadList() {
    const data = await api<{ orders: OrderRow[] }>("/orders");
    setOrders(data.orders);
  }

  async function load() {
    try {
      await loadList();
      if (isAdmin) {
        const cust = await api<{ customers: Customer[] }>("/admin/customers");
        setCustomers(cust.customers.filter((c) => c.role === "customer" || c.role === "admin"));
        if (!customerId && cust.customers[0]) {
          setCustomerId(cust.customers.find((c) => c.role === "customer")?.id ?? cust.customers[0]!.id);
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.failedLoad"));
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openDetail(id: string) {
    if (expandedId === id) {
      setExpandedId(null);
      setDetail(null);
      return;
    }
    setExpandedId(id);
    setError("");
    try {
      const data = await api<OrderDetail>(`/orders/${id}`);
      setDetail(data);
      setPricingTotal(
        data.order.totalAmountUsd != null ? String(data.order.totalAmountUsd) : "",
      );
      setStatusEdit(data.order.status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.failedLoad"));
    }
  }

  function updateStyle(key: string, patch: Partial<DraftStyle>) {
    setStyles((prev) =>
      prev.map((st) => {
        if (st.key !== key) return st;
        const next = { ...st, ...patch };
        if (patch.colorsText !== undefined || patch.sizesText !== undefined) {
          const colors = parseList(next.colorsText);
          const sizes = parseList(next.sizesText);
          next.qtyMatrix = mergeMatrix(st.qtyMatrix, colors, sizes);
        }
        return next;
      }),
    );
  }

  function setCell(key: string, color: string, size: string, qty: number) {
    setStyles((prev) =>
      prev.map((st) => {
        if (st.key !== key) return st;
        const qtyMatrix = { ...st.qtyMatrix, [color]: { ...(st.qtyMatrix[color] ?? {}) } };
        qtyMatrix[color]![size] = qty;
        return { ...st, qtyMatrix };
      }),
    );
  }

  function fillAll(key: string) {
    const st = styles.find((s) => s.key === key);
    if (!st) return;
    const n = Number(st.fillValue) || 0;
    const colors = parseList(st.colorsText);
    const sizes = parseList(st.sizesText);
    const qtyMatrix = emptyMatrix(colors, sizes);
    for (const c of colors) for (const s of sizes) qtyMatrix[c]![s] = n;
    updateStyle(key, { qtyMatrix });
  }

  function fillRow(key: string, color: string) {
    const st = styles.find((s) => s.key === key);
    if (!st) return;
    const n = Number(st.fillValue) || 0;
    const sizes = parseList(st.sizesText);
    const qtyMatrix = { ...st.qtyMatrix, [color]: { ...(st.qtyMatrix[color] ?? {}) } };
    for (const s of sizes) qtyMatrix[color]![s] = n;
    updateStyle(key, { qtyMatrix });
  }

  function fillCol(key: string, size: string) {
    const st = styles.find((s) => s.key === key);
    if (!st) return;
    const n = Number(st.fillValue) || 0;
    const colors = parseList(st.colorsText);
    const qtyMatrix = { ...st.qtyMatrix };
    for (const c of colors) {
      qtyMatrix[c] = { ...(qtyMatrix[c] ?? {}), [size]: n };
    }
    updateStyle(key, { qtyMatrix });
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const payloadStyles = styles
        .filter((s) => s.styleName.trim())
        .map((s) => ({
          styleName: s.styleName.trim(),
          clientStyleNo: s.clientStyleNo.trim() || undefined,
          colors: parseList(s.colorsText),
          sizes: parseList(s.sizesText),
          qtyMatrix: s.qtyMatrix,
          unitPriceUsd: s.unitPrice.trim() ? Number(s.unitPrice) : null,
        }));
      if (payloadStyles.length === 0) {
        setError(t("orders.needStyle"));
        return;
      }
      await api("/orders", {
        method: "POST",
        body: JSON.stringify({
          customerId: isAdmin ? customerId || undefined : undefined,
          shipTo: shipTo || undefined,
          targetDelivery: targetDelivery || undefined,
          notes: notes || undefined,
          totalAmountUsd:
            isAdmin && totalAmountUsd.trim()
              ? Number(totalAmountUsd)
              : undefined,
          styles: payloadStyles,
          submit: true,
        }),
      });
      setShipTo("");
      setTargetDelivery("");
      setNotes("");
      setTotalAmountUsd("");
      setStyles([newDraftStyle()]);
      await loadList();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.createFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function savePricing() {
    if (!detail || !isAdmin) return;
    setBusy(true);
    setError("");
    try {
      const data = await api<OrderDetail>(`/orders/${detail.order.id}/pricing`, {
        method: "PATCH",
        body: JSON.stringify({
          totalAmountUsd: Number(pricingTotal),
          rebuildInstallments: true,
        }),
      });
      setDetail(data);
      await loadList();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.updateFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function saveStatus() {
    if (!detail || !isAdmin) return;
    setBusy(true);
    setError("");
    try {
      const data = await api<OrderDetail>(`/orders/${detail.order.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: statusEdit }),
      });
      setDetail(data);
      await loadList();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.updateFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function markInstallmentPaid(instId: string) {
    if (!detail || !isAdmin) return;
    setBusy(true);
    setError("");
    try {
      const data = await api<OrderDetail>(
        `/orders/${detail.order.id}/installments/${instId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ paymentStatus: "paid" }),
        },
      );
      setDetail(data);
      await loadList();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.updateFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function uploadStyleImages(orderId: string, styleId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      for (const f of Array.from(files)) fd.append("file", f);
      await apiUpload(`/orders/${orderId}/styles/${styleId}/images`, fd);
      const data = await api<OrderDetail>(`/orders/${orderId}`);
      setDetail(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("files.uploadFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1 className="page-title">{t("orders.title")}</h1>
      <p className="page-sub">{t("orders.sub")}</p>
      {error && <p className="error">{error}</p>}

      <div className="panel stack" style={{ marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{t("orders.new")}</h2>
        <form className="stack" onSubmit={(e) => void onCreate(e)}>
          {isAdmin && (
            <div className="grid-2">
              <label>
                {t("admin.customer")}
                <select
                  required
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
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
                {t("orders.totalUsd")}
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={totalAmountUsd}
                  onChange={(e) => setTotalAmountUsd(e.target.value)}
                  placeholder="optional"
                />
              </label>
            </div>
          )}
          <div className="grid-2">
            <label>
              {t("orders.shipTo")}
              <textarea
                rows={2}
                value={shipTo}
                onChange={(e) => setShipTo(e.target.value)}
              />
            </label>
            <label>
              {t("orders.targetDelivery")}
              <input
                type="date"
                value={targetDelivery}
                onChange={(e) => setTargetDelivery(e.target.value)}
              />
            </label>
          </div>
          <label>
            {t("orders.notes")}
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>

          {styles.map((st, idx) => {
            const colors = parseList(st.colorsText);
            const sizes = parseList(st.sizesText);
            return (
              <div key={st.key} className="panel stack" style={{ background: "var(--accent-soft)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                  <strong>
                    {t("orders.style")} #{idx + 1}
                  </strong>
                  {styles.length > 1 && (
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => setStyles((prev) => prev.filter((s) => s.key !== st.key))}
                    >
                      {t("orders.removeStyle")}
                    </button>
                  )}
                </div>
                <div className="grid-2">
                  <label>
                    {t("orders.styleName")}
                    <input
                      required
                      value={st.styleName}
                      onChange={(e) => updateStyle(st.key, { styleName: e.target.value })}
                    />
                  </label>
                  <label>
                    {t("orders.clientStyleNo")}
                    <input
                      value={st.clientStyleNo}
                      onChange={(e) => updateStyle(st.key, { clientStyleNo: e.target.value })}
                    />
                  </label>
                  <label>
                    {t("orders.colors")}
                    <input
                      value={st.colorsText}
                      onChange={(e) => updateStyle(st.key, { colorsText: e.target.value })}
                      placeholder="Black, White, Navy"
                    />
                  </label>
                  <label>
                    {t("orders.sizes")}
                    <input
                      value={st.sizesText}
                      onChange={(e) => updateStyle(st.key, { sizesText: e.target.value })}
                      placeholder="S, M, L, XL"
                    />
                  </label>
                  <label>
                    {t("orders.unitPrice")}
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={st.unitPrice}
                      onChange={(e) => updateStyle(st.key, { unitPrice: e.target.value })}
                    />
                  </label>
                </div>

                <div className="stack" style={{ gap: 8 }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "end" }}>
                    <label style={{ margin: 0 }}>
                      {t("orders.batchQty")}
                      <input
                        type="number"
                        min={0}
                        value={st.fillValue}
                        onChange={(e) => updateStyle(st.key, { fillValue: e.target.value })}
                        style={{ width: 96 }}
                      />
                    </label>
                    <button type="button" className="btn secondary" onClick={() => fillAll(st.key)}>
                      {t("orders.fillAll")}
                    </button>
                  </div>
                  {colors.length > 0 && sizes.length > 0 ? (
                    <div style={{ overflowX: "auto" }}>
                      <table className="table qty-matrix">
                        <thead>
                          <tr>
                            <th>{t("orders.color")}</th>
                            {sizes.map((s) => (
                              <th key={s}>
                                <button
                                  type="button"
                                  className="btn ghost"
                                  style={{ padding: "2px 6px", fontSize: "0.8rem" }}
                                  onClick={() => fillCol(st.key, s)}
                                  title={t("orders.fillCol")}
                                >
                                  {s}
                                </button>
                              </th>
                            ))}
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {colors.map((c) => (
                            <tr key={c}>
                              <td>
                                <button
                                  type="button"
                                  className="btn ghost"
                                  style={{ padding: "2px 6px", fontSize: "0.8rem" }}
                                  onClick={() => fillRow(st.key, c)}
                                  title={t("orders.fillRow")}
                                >
                                  {c}
                                </button>
                              </td>
                              {sizes.map((s) => (
                                <td key={s}>
                                  <input
                                    type="number"
                                    min={0}
                                    className="qty-input"
                                    value={st.qtyMatrix[c]?.[s] ?? 0}
                                    onChange={(e) =>
                                      setCell(st.key, c, s, Number(e.target.value) || 0)
                                    }
                                  />
                                </td>
                              ))}
                              <td className="muted">{sumMatrix({ [c]: st.qtyMatrix[c] ?? {} })}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="muted">{t("orders.needColorsSizes")}</p>
                  )}
                  <p className="muted">
                    {t("orders.stylePcs", { count: String(sumMatrix(st.qtyMatrix)) })}
                    {st.unitPrice.trim()
                      ? ` · ${t("orders.styleAmount", {
                          amount: (sumMatrix(st.qtyMatrix) * (Number(st.unitPrice) || 0)).toFixed(2),
                        })}`
                      : ""}
                  </p>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            className="btn secondary"
            onClick={() => setStyles((prev) => [...prev, newDraftStyle()])}
          >
            {t("orders.addStyle")}
          </button>

          <p className="muted">
            {t("orders.totalPcs", { count: String(draftTotalPcs) })}
            {draftGoodsTotal > 0
              ? ` · ${t("orders.goodsTotal", { amount: draftGoodsTotal.toFixed(2) })}`
              : ""}
          </p>
          <button className="btn" type="submit" disabled={busy || draftTotalPcs <= 0}>
            {busy ? t("orders.creating") : t("orders.create")}
          </button>
        </form>
      </div>

      <div className="panel">
        {orders.length === 0 ? (
          <div className="empty">{t("orders.empty")}</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>{t("orders.colNo")}</th>
                <th>{t("common.status")}</th>
                <th>{t("orders.colPayment")}</th>
                <th>{t("orders.colTotal")}</th>
                <th>{t("common.created")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <Fragment key={o.id}>
                  <tr>
                    <td>
                      <strong>{o.orderNo}</strong>
                    </td>
                    <td>
                      <span className="badge">{o.status}</span>
                    </td>
                    <td>
                      <span className="badge">{o.paymentStatus}</span>
                    </td>
                    <td>
                      {o.totalAmountUsd != null ? `$${o.totalAmountUsd.toFixed(2)}` : "—"}
                    </td>
                    <td className="muted">{o.createdAt.slice(0, 10)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => void openDetail(o.id)}
                      >
                        {expandedId === o.id ? t("orders.hide") : t("orders.view")}
                      </button>
                    </td>
                  </tr>
                  {expandedId === o.id && detail?.order.id === o.id && (
                    <tr>
                      <td colSpan={6}>
                        <div className="stack" style={{ gap: 16 }}>
                          <p className="muted" style={{ margin: 0 }}>
                            {t("orders.totalPcs", { count: String(detail.totalPcs) })}
                            {detail.goodsTotalUsd > 0
                              ? ` · ${t("orders.goodsTotal", {
                                  amount: detail.goodsTotalUsd.toFixed(2),
                                })}`
                              : ""}
                            {detail.order.shipTo
                              ? ` · ${t("orders.shipTo")}: ${detail.order.shipTo}`
                              : ""}
                            {detail.order.targetDelivery
                              ? ` · ${t("orders.targetDelivery")}: ${detail.order.targetDelivery}`
                              : ""}
                          </p>
                          {detail.order.notes && (
                            <p style={{ margin: 0 }}>
                              {t("orders.notes")}: {detail.order.notes}
                            </p>
                          )}

                          {detail.styles.map((st) => (
                            <div key={st.id} className="stack" style={{ gap: 8 }}>
                              <strong>
                                {st.styleName}
                                {st.clientStyleNo ? ` (${st.clientStyleNo})` : ""} —{" "}
                                {st.totalPcs} pcs
                                {st.unitPriceUsd != null
                                  ? ` · $${st.unitPriceUsd.toFixed(2)} × ${st.totalPcs} = $${(st.lineAmountUsd ?? 0).toFixed(2)}`
                                  : ""}
                              </strong>
                              <div style={{ overflowX: "auto" }}>
                                <table className="table qty-matrix">
                                  <thead>
                                    <tr>
                                      <th />
                                      {st.sizes.map((s) => (
                                        <th key={s}>{s}</th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {st.colors.map((c) => (
                                      <tr key={c}>
                                        <td>{c}</td>
                                        {st.sizes.map((s) => (
                                          <td key={s}>{st.qtyMatrix[c]?.[s] ?? 0}</td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                              {(st.images.length > 0 ||
                                ["draft", "submitted"].includes(detail.order.status) ||
                                isAdmin) && (
                                <div className="stack" style={{ gap: 6 }}>
                                  {st.images.length === 0 ? (
                                    <p className="muted" style={{ margin: 0 }}>
                                      {t("orders.noImages")}
                                    </p>
                                  ) : (
                                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                                      {st.images.map((img) => (
                                        <li key={img.id}>
                                          <a
                                            href={styleImageUrl(img.id)}
                                            target="_blank"
                                            rel="noreferrer"
                                          >
                                            {img.filename}
                                          </a>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                  {(isAdmin ||
                                    ["draft", "submitted"].includes(detail.order.status)) && (
                                    <label>
                                      {t("orders.uploadImages")}
                                      <input
                                        type="file"
                                        multiple
                                        accept="image/*,.pdf,.zip"
                                        onChange={(e) =>
                                          void uploadStyleImages(
                                            detail.order.id,
                                            st.id,
                                            e.target.files,
                                          )
                                        }
                                      />
                                    </label>
                                  )}
                                </div>
                              )}
                            </div>
                          ))}

                          <div>
                            <strong>{t("orders.installments")}</strong>
                            {detail.installments.length === 0 ? (
                              <p className="muted">{t("orders.noInstallments")}</p>
                            ) : (
                              <table className="table">
                                <thead>
                                  <tr>
                                    <th>#</th>
                                    <th>{t("orders.instLabel")}</th>
                                    <th>{t("orders.instAmount")}</th>
                                    <th>{t("common.status")}</th>
                                    <th />
                                  </tr>
                                </thead>
                                <tbody>
                                  {detail.installments.map((inst) => (
                                    <tr key={inst.id}>
                                      <td>{inst.seq}</td>
                                      <td>
                                        {inst.label}
                                        {inst.percent != null ? ` (${inst.percent}%)` : ""}
                                      </td>
                                      <td>${inst.amountUsd.toFixed(2)}</td>
                                      <td>
                                        <span className="badge">{inst.paymentStatus}</span>
                                      </td>
                                      <td>
                                        {isAdmin && inst.paymentStatus !== "paid" && (
                                          <button
                                            type="button"
                                            className="btn secondary"
                                            disabled={busy}
                                            onClick={() => void markInstallmentPaid(inst.id)}
                                          >
                                            {t("orders.markPaid")}
                                          </button>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </div>

                          {isAdmin && (
                            <div className="grid-2">
                              <div className="stack">
                                <label>
                                  {t("orders.totalUsd")}
                                  <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={pricingTotal}
                                    onChange={(e) => setPricingTotal(e.target.value)}
                                  />
                                </label>
                                <button
                                  type="button"
                                  className="btn"
                                  disabled={busy || !pricingTotal}
                                  onClick={() => void savePricing()}
                                >
                                  {t("orders.savePricing")}
                                </button>
                              </div>
                              <div className="stack">
                                <label>
                                  {t("common.status")}
                                  <select
                                    value={statusEdit}
                                    onChange={(e) => setStatusEdit(e.target.value)}
                                  >
                                    {ORDER_STATUSES.map((s) => (
                                      <option key={s} value={s}>
                                        {s}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <button
                                  type="button"
                                  className="btn secondary"
                                  disabled={busy}
                                  onClick={() => void saveStatus()}
                                >
                                  {t("orders.saveStatus")}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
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
