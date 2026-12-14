import { Fragment, useEffect, useState } from "react";
import { api, ApiError, attachmentDownloadUrl } from "../lib/api";
import { useI18n } from "../i18n/I18nProvider";

type Shipment = {
  id: string;
  shipmentNo: string;
  carrier: string | null;
  trackingNo: string | null;
  status: string;
  contentSummary: string | null;
  createdAt: string;
};

type Attachment = {
  id: string;
  filename: string;
  mime: string | null;
  size: number | null;
  createdAt: string;
};

export function ShipmentsPage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<Shipment[]>([]);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<Record<string, Attachment[]>>({});

  useEffect(() => {
    void (async () => {
      try {
        const data = await api<{ shipments: Shipment[] }>("/shipments");
        setRows(data.shipments);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t("common.failedLoad"));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggleExpand(id: string) {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    try {
      const data = await api<{ attachments: Attachment[] }>(`/shipments/${id}`);
      setAttachments((prev) => ({ ...prev, [id]: data.attachments }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.failedLoad"));
    }
  }

  return (
    <section>
      <h1 className="page-title">{t("shipments.title")}</h1>
      <p className="page-sub">{t("shipments.sub")}</p>
      {error && <p className="error">{error}</p>}
      <div className="panel">
        {rows.length === 0 ? (
          <div className="empty">{t("shipments.empty")}</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>{t("shipments.colNo")}</th>
                <th>{t("shipments.colCarrier")}</th>
                <th>{t("shipments.colTracking")}</th>
                <th>{t("shipments.colStatus")}</th>
                <th>{t("shipments.colSummary")}</th>
                <th>{t("files.attachments")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <Fragment key={s.id}>
                  <tr>
                    <td>
                      <strong>{s.shipmentNo}</strong>
                    </td>
                    <td>{s.carrier || "—"}</td>
                    <td>{s.trackingNo || "—"}</td>
                    <td>
                      <span className="badge">{s.status}</span>
                    </td>
                    <td className="muted">{s.contentSummary || "—"}</td>
                    <td>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => void toggleExpand(s.id)}
                      >
                        {expandedId === s.id ? t("files.hide") : t("files.view")}
                      </button>
                    </td>
                  </tr>
                  {expandedId === s.id && (
                    <tr>
                      <td colSpan={6}>
                        {(attachments[s.id] ?? []).length === 0 ? (
                          <p className="muted">{t("files.empty")}</p>
                        ) : (
                          <ul style={{ margin: 0, paddingLeft: 18 }}>
                            {(attachments[s.id] ?? []).map((a) => (
                              <li key={a.id}>
                                <a
                                  href={attachmentDownloadUrl("shipments", a.id)}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {a.filename}
                                </a>
                              </li>
                            ))}
                          </ul>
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
