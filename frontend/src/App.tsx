/**
 * Route table for the whole app. Phase 2 agents must NOT edit this file:
 * replace the page files under src/pages/ and the guards under
 * src/components/auth/ instead.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { RequireBusinessProfile } from "@/components/auth/RequireBusinessProfile";
import { AppShell } from "@/components/layout/AppShell";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/context/AuthContext";
import { queryClient } from "@/lib/queryClient";

// Each page is its own chunk, loaded on first visit.
const AuthCallbackPage = lazy(() => import("@/pages/AuthCallbackPage"));
const ClientCreatePage = lazy(() => import("@/pages/ClientCreatePage"));
const ClientDetailPage = lazy(() => import("@/pages/ClientDetailPage"));
const ClientEditPage = lazy(() => import("@/pages/ClientEditPage"));
const ClientsPage = lazy(() => import("@/pages/ClientsPage"));
const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const InvoiceCreatePage = lazy(() => import("@/pages/InvoiceCreatePage"));
const InvoiceDetailPage = lazy(() => import("@/pages/InvoiceDetailPage"));
const InvoiceEditPage = lazy(() => import("@/pages/InvoiceEditPage"));
const InvoicesPage = lazy(() => import("@/pages/InvoicesPage"));
const LoginPage = lazy(() => import("@/pages/LoginPage"));
const ProfilePage = lazy(() => import("@/pages/ProfilePage"));
const RegisterPage = lazy(() => import("@/pages/RegisterPage"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));

function PageFallback() {
  return (
    <div
      className="flex min-h-[50vh] items-center justify-center"
      role="status"
      aria-label="Loading"
    >
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        {/* Public */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />

        {/* Authenticated */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/settings" element={<SettingsPage />} />

            {/* Requires a business profile (otherwise redirected to /settings) */}
            <Route element={<RequireBusinessProfile />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/clients" element={<ClientsPage />} />
              <Route path="/clients/new" element={<ClientCreatePage />} />
              <Route path="/clients/:id" element={<ClientDetailPage />} />
              <Route path="/clients/:id/edit" element={<ClientEditPage />} />
              <Route path="/invoices" element={<InvoicesPage />} />
              <Route path="/invoices/new" element={<InvoiceCreatePage />} />
              <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
              <Route path="/invoices/:id/edit" element={<InvoiceEditPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
          <Toaster position="top-right" richColors closeButton />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
