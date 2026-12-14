import { Fragment, useEffect, useState, type FormEvent } from "react";
import { api, apiUpload, ApiError, attachmentDownloadUrl } from "../lib/api";
import { useI18n } from "../i18n/I18nProvider";

type Design = {
  id: string;
  styleName: string;
  clientStyleNo: string | null;
  category: string | null;
  needSample: number;
  status: string;
  createdAt: string;
};

type Attachment = {
  id: string;
  filename: string;
  mime: string | null;
  size: number | null;
  createdAt: string;
};

function formatSize(n: number | null): string {
  if (n == null) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function DesignsPage() {
  const { t } = useI18n();
  const [designs, setDesigns] = useState<Design[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    styleName: "",
    clientStyleNo: "",
    category: "Tee",
    colors: "",
    sizeRange: "",
    fabric: "",
    needSample: true,
    estProductionQty: "",
    notes: "",
  });
  const [pendingFiles, setPendingFiles] = useState<FileList | null>(null);
  const [busy, setBusy] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [attachmentsByDesign, setAttachmentsByDesign] = useState<
    Record<string, Attachment[]>
  >({});
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  async function load() {
    try {
      const data = await api<{ designs: Design[] }>("/designs");
      setDesigns(data.designs);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.failedLoad"));
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadAttachments(designId: string) {
    try {
      const data = await api<{ attachments: Attachment[] }>(`/designs/${designId}`);
      setAttachmentsByDesign((prev) => ({ ...prev, [designId]: data.attachments }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.failedLoad"));
    }
  }

  async function toggleExpand(designId: string) {
    if (expandedId === designId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(designId);
    await loadAttachments(designId);
  }

  async function uploadToDesign(designId: string, files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;
    setUploadingId(designId);
    setError("");
    try {
      const fd = new FormData();
      for (const f of list) fd.append("file", f);
      await apiUpload<{ attachments: Attachment[] }>(
        `/designs/${designId}/attachments`,
        fd,
      );
      await loadAttachments(designId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("files.uploadFailed"));
    } finally {
      setUploadingId(null);
    }
  }

  async function deleteAttachment(designId: string, attId: string) {
    setError("");
    try {
      await api(`/designs/attachments/${attId}`, { method: "DELETE", body: "{}" });
      await loadAttachments(designId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("files.deleteFailed"));
    }
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await api<{ design: Design }>("/designs", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          estProductionQty: form.estProductionQty
            ? Number(form.estProductionQty)
            : undefined,
        }),
      });
      if (pendingFiles && pendingFiles.length > 0) {
        await uploadToDesign(created.design.id, pendingFiles);
      }
      setForm({
        styleName: "",
        clientStyleNo: "",
        category: "Tee",
        colors: "",
        sizeRange: "",
        fabric: "",
        needSample: true,
        estProductionQty: "",
        notes: "",
      });
      setPendingFiles(null);
      await load();
      setExpandedId(created.design.id);
      await loadAttachments(created.design.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.createFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1 className="page-title">{t("designs.title")}</h1>
      <p className="page-sub">{t("designs.sub")}</p>

      <div className="panel stack" style={{ marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{t("designs.new")}</h2>
        <form className="stack" onSubmit={(e) => void onCreate(e)}>
          <div className="grid-2">
            <label>
              {t("designs.styleName")}
              <input
                required
                value={form.styleName}
                onChange={(e) => setForm({ ...form, styleName: e.target.value })}
              />
            </label>
            <label>
              {t("designs.clientStyleNo")}
              <input
                value={form.clientStyleNo}
                onChange={(e) => setForm({ ...form, clientStyleNo: e.target.value })}
              />
            </label>
            <label>
              {t("designs.category")}
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option>Tee</option>
                <option>Hoodie</option>
                <option>Dress</option>
                <option>Outerwear</option>
                <option>Other</option>
              </select>
            </label>
            <label>
              {t("designs.estQty")}
              <input
                type="number"
                min={0}
                value={form.estProductionQty}
                onChange={(e) => setForm({ ...form, estProductionQty: e.target.value })}
              />
            </label>
            <label>
              {t("designs.colors")}
              <input
                value={form.colors}
                onChange={(e) => setForm({ ...form, colors: e.target.value })}
              />
            </label>
            <label>
              {t("designs.sizeRange")}
              <input
                value={form.sizeRange}
                onChange={(e) => setForm({ ...form, sizeRange: e.target.value })}
              />
            </label>
          </div>
          <label>
            {t("designs.fabric")}
            <textarea
              value={form.fabric}
              onChange={(e) => setForm({ ...form, fabric: e.target.value })}
            />
          </label>
          <label>
            {t("designs.notes")}
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </label>
          <label>
            {t("files.attachments")}
            <input
              type="file"
              multiple
              onChange={(e) => setPendingFiles(e.target.files)}
            />
          </label>
          <p className="muted">{t("files.hint")}</p>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input
              type="checkbox"
              checked={form.needSample}
              onChange={(e) => setForm({ ...form, needSample: e.target.checked })}
            />
            {t("designs.needSample")}
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn" type="submit" disabled={busy}>
            {busy ? t("designs.saving") : t("designs.submit")}
          </button>
        </form>
      </div>

      <div className="panel">
        {designs.length === 0 ? (
          <div className="empty">{t("designs.empty")}</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>{t("designs.colStyle")}</th>
                <th>{t("designs.colCategory")}</th>
                <th>{t("designs.colSample")}</th>
                <th>{t("common.status")}</th>
                <th>{t("common.created")}</th>
                <th>{t("files.attachments")}</th>
              </tr>
            </thead>
            <tbody>
              {designs.map((d) => (
                <Fragment key={d.id}>
                  <tr>
                    <td>
                      <strong>{d.styleName}</strong>
                      {d.clientStyleNo && (
                        <div className="muted">{d.clientStyleNo}</div>
                      )}
                    </td>
                    <td>{d.category || "—"}</td>
                    <td>{d.needSample ? t("common.yes") : t("common.no")}</td>
                    <td>
                      <span className="badge">{d.status}</span>
                    </td>
                    <td className="muted">{d.createdAt.slice(0, 10)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => void toggleExpand(d.id)}
                      >
                        {expandedId === d.id ? t("files.hide") : t("files.manage")}
                      </button>
                    </td>
                  </tr>
                  {expandedId === d.id && (
                    <tr>
                      <td colSpan={6}>
                        <div className="stack" style={{ padding: "8px 0" }}>
                          <label>
                            {t("files.uploadMore")}
                            <input
                              type="file"
                              multiple
                              disabled={uploadingId === d.id}
                              onChange={(e) => {
                                if (e.target.files?.length) {
                                  void uploadToDesign(d.id, e.target.files);
                                  e.target.value = "";
                                }
                              }}
                            />
                          </label>
                          {uploadingId === d.id && (
                            <p className="muted">{t("files.uploading")}</p>
                          )}
                          {(attachmentsByDesign[d.id] ?? []).length === 0 ? (
                            <p className="muted">{t("files.empty")}</p>
                          ) : (
                            <ul style={{ margin: 0, paddingLeft: 18 }}>
                              {(attachmentsByDesign[d.id] ?? []).map((a) => (
                                <li key={a.id} className="row" style={{ marginBottom: 6 }}>
                                  <a
                                    href={attachmentDownloadUrl("designs", a.id)}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    {a.filename}
                                  </a>
                                  <span className="muted">{formatSize(a.size)}</span>
                                  <button
                                    type="button"
                                    className="btn ghost"
                                    onClick={() => void deleteAttachment(d.id, a.id)}
                                  >
                                    {t("files.delete")}
                                  </button>
                                </li>
                              ))}
                            </ul>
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
