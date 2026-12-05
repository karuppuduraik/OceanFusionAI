import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from '../components/layout/AppLayout';
import ProtectedRoute from '../components/layout/ProtectedRoute';

const LoginPage = lazy(() => import('../pages/LoginPage'));
const RegisterPage = lazy(() => import('../pages/RegisterPage'));
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const OceanMapPage = lazy(() => import('../pages/OceanMapPage'));
const AnalyticsPage = lazy(() => import('../pages/AnalyticsPage'));
const AlertsPage = lazy(() => import('../pages/AlertsPage'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));
const AdminPanelPage = lazy(() => import('../pages/AdminPanelPage'));

function RouteLoader() {
  return (
    <div className="flex h-full min-h-[260px] w-full items-center justify-center p-6">
      <div className="ios-glass-pill rounded-full px-4 py-2 flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
        <span className="w-3.5 h-3.5 rounded-full border-2 border-sky-500 border-t-transparent animate-spin" />
        <span>Loading view...</span>
      </div>
    </div>
  );
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        {/* Public Authentication Routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Protected Layout Routes */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/map" element={<OceanMapPage />} />
            <Route path="/predictions" element={<Navigate to="/dashboard" replace />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/alerts" element={<AlertsPage />} />
            <Route path="/profile" element={<ProfilePage />} />

            {/* Admin Protected Route */}
            <Route element={<ProtectedRoute requireAdmin={true} />}>
              <Route path="/admin" element={<AdminPanelPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
