import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { useAuth } from "./lib/auth";
import { useI18n } from "./i18n/I18nProvider";
import { HomePage } from "./pages/Home";
import { LoginPage } from "./pages/Login";
import { RegisterPage } from "./pages/Register";
import { DashboardPage } from "./pages/Dashboard";
import { DesignsPage } from "./pages/Designs";
import { SamplesPage } from "./pages/Samples";
import { QuotesPage } from "./pages/Quotes";
import { OrdersPage } from "./pages/Orders";
import { ShipmentsPage } from "./pages/Shipments";
import { PaymentRecordsPage } from "./pages/PaymentRecords";
import { PaymentInfoPage } from "./pages/PaymentInfo";
import { PayLinkPage } from "./pages/PayLink";
import { AdminPage } from "./pages/admin/Admin";

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <p className="muted">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <p className="muted">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "admin") return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="pay/:token" element={<PayLinkPage />} />
        <Route path="payment-info" element={<PaymentInfoPage />} />
        <Route
          path="dashboard"
          element={
            <RequireAuth>
              <DashboardPage />
            </RequireAuth>
          }
        />
        <Route
          path="designs"
          element={
            <RequireAuth>
              <DesignsPage />
            </RequireAuth>
          }
        />
        <Route
          path="samples"
          element={
            <RequireAuth>
              <SamplesPage />
            </RequireAuth>
          }
        />
        <Route
          path="quotes"
          element={
            <RequireAuth>
              <QuotesPage />
            </RequireAuth>
          }
        />
        <Route
          path="orders"
          element={
            <RequireAuth>
              <OrdersPage />
            </RequireAuth>
          }
        />
        <Route
          path="shipments"
          element={
            <RequireAuth>
              <ShipmentsPage />
            </RequireAuth>
          }
        />
        <Route
          path="payments"
          element={
            <RequireAuth>
              <PaymentRecordsPage />
            </RequireAuth>
          }
        />
        <Route
          path="admin/*"
          element={
            <RequireAdmin>
              <AdminPage />
            </RequireAdmin>
          }
        />
      </Route>
    </Routes>
  );
}
