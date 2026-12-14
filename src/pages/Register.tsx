import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError, type ApiUser } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useI18n } from "../i18n/I18nProvider";

export function RegisterPage() {
  const { setUser } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    email: "",
    password: "",
    companyName: "",
    contactName: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await api<{ user: ApiUser }>("/auth/register", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setUser(data.user);
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("register.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap panel">
      <h1 className="page-title">{t("register.title")}</h1>
      <p className="page-sub">{t("register.sub")}</p>
      <form className="stack" onSubmit={(e) => void onSubmit(e)}>
        <label>
          {t("register.company")}
          <input
            value={form.companyName}
            onChange={(e) => setForm({ ...form, companyName: e.target.value })}
          />
        </label>
        <label>
          {t("register.contact")}
          <input
            value={form.contactName}
            onChange={(e) => setForm({ ...form, contactName: e.target.value })}
          />
        </label>
        <label>
          {t("common.email")}
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
        </label>
        <label>
          {t("register.password")}
          <input
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
            minLength={8}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn" type="submit" disabled={busy}>
          {busy ? t("register.creating") : t("register.submit")}
        </button>
      </form>
      <p className="muted" style={{ marginTop: 16 }}>
        {t("register.hasAccount")} <Link to="/login">{t("register.loginLink")}</Link>
      </p>
    </div>
  );
}
