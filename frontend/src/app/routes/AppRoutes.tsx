import React, { Suspense } from 'react';
import { Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '@entities/session/model';
import { AuthPage, PrivateRoute } from '@features/auth';
import { hasCapability } from '@entities/session/model/accessControl';
import HomePage from '@app/pages/HomePage';
import { SettingsPage } from '@app/pages/ProfilePage';
import MainLayout from '@widgets/layout/MainLayout';

const About = React.lazy(() => import('@app/pages/About'));
const Privacy = React.lazy(() => import('@app/pages/Privacy'));
const Terms = React.lazy(() => import('@app/pages/Terms'));
const Help = React.lazy(() => import('@app/pages/Help'));
const Developers = React.lazy(() => import('@app/pages/Developers'));
const Status = React.lazy(() => import('@app/pages/Status'));
const ExternalRedirectPage = React.lazy(() => import('@app/pages/ExternalRedirectPage'));
const PostDetailPage = React.lazy(() => import('@app/pages/PostDetailPage'));
const SearchPage = React.lazy(() => import('@app/pages/SearchPage'));
const ProfilePage = React.lazy(() => import('@app/pages/ProfilePage'));
const AlgorithmsPage = React.lazy(() => import('@app/pages/AlgorithmsPage'));
const AlgorithmDetailPage = React.lazy(() => import('@app/pages/AlgorithmDetailPage'));
const AlgorithmComparePage = React.lazy(() => import('@app/pages/AlgorithmComparePage'));
const PluginsPage = React.lazy(() => import('@app/pages/PluginsPage'));
const PluginDetailPage = React.lazy(() => import('@app/pages/PluginDetailPage'));
const PluginStudioPage = React.lazy(() => import('@app/pages/PluginStudioPage'));
const HotEventsPage = React.lazy(() => import('@app/pages/HotEventsPage'));
const HotEventDetailPage = React.lazy(() => import('@app/pages/HotEventDetailPage'));
const AlgorithmStudioPage = React.lazy(() => import('@app/pages/AlgorithmStudioPage'));
const AdminDashboard = React.lazy(() => import('@features/admin'));

const LAUNCH_CORE_ONLY = true;
const SHOW_ALGORITHMS = true;
const SHOW_PLUGINS = true;

const withRouteSuspense = (children: React.ReactNode) => (
  <Suspense fallback={null}>
    {children}
  </Suspense>
);

const AuthenticatedShell = () => (
  <PrivateRoute>
    <MainLayout>
      <Outlet />
    </MainLayout>
  </PrivateRoute>
);

const PublicShell = () => (
  <MainLayout>
    <Outlet />
  </MainLayout>
);

const AppRoutes: React.FC = () => {
  const { user } = useAuthStore();
  const canAccessAdmin = hasCapability(user, 'admin:access');

  return (
    <Routes>
      <Route
        path="/"
        element={<Navigate to="/home" replace />}
      />

      <Route path="/flow/login" element={<AuthPage mode="login-identifier" />} />
      <Route path="/flow/register" element={<AuthPage mode="register-username" />} />
      <Route path="/flow/verify" element={<AuthPage mode="verify" />} />
      <Route path="/flow/reset" element={<AuthPage mode="reset" />} />
      <Route path="/reset-password/:token" element={<AuthPage mode="reset" />} />

      <Route path="/login" element={<Navigate to="/flow/login" replace />} />
      <Route path="/register" element={<Navigate to="/flow/register" replace />} />
      <Route path="/flow/login/password" element={<Navigate to="/flow/login" replace />} />
      <Route path="/flow/register/email" element={<Navigate to="/flow/register" replace />} />
      <Route path="/flow/register/password" element={<Navigate to="/flow/register" replace />} />
      <Route path="/flow/register/verify" element={<Navigate to="/flow/register" replace />} />

      <Route element={<PublicShell />}>
        <Route path="/home" element={<HomePage />} />
        <Route path="/:username/status/:id/photo/:mediaIndex" element={withRouteSuspense(<PostDetailPage />)} />
        <Route path="/:username/status/:id" element={withRouteSuspense(<PostDetailPage />)} />
        <Route path="/:username/photo" element={withRouteSuspense(<ProfilePage />)} />
        <Route path="/:username/header_photo" element={withRouteSuspense(<ProfilePage />)} />
        <Route path="/:username" element={withRouteSuspense(<ProfilePage />)} />
      </Route>

      <Route element={<AuthenticatedShell />}>
        <Route path="/search" element={LAUNCH_CORE_ONLY ? <Navigate to="/home" replace /> : withRouteSuspense(<SearchPage />)} />
        <Route path="/algorithms" element={SHOW_ALGORITHMS ? withRouteSuspense(<AlgorithmsPage />) : <Navigate to="/home" replace />} />
        <Route path="/algorithms/studio" element={SHOW_ALGORITHMS ? withRouteSuspense(<AlgorithmStudioPage />) : <Navigate to="/algorithms" replace />} />
        <Route path="/algorithms/studio/:id" element={SHOW_ALGORITHMS ? withRouteSuspense(<AlgorithmStudioPage />) : <Navigate to="/algorithms" replace />} />
        <Route path="/algorithms/compare" element={SHOW_ALGORITHMS ? withRouteSuspense(<AlgorithmComparePage />) : <Navigate to="/home" replace />} />
        <Route path="/algorithms/:id" element={SHOW_ALGORITHMS ? withRouteSuspense(<AlgorithmDetailPage />) : <Navigate to="/home" replace />} />
        <Route path="/plugins" element={SHOW_PLUGINS ? withRouteSuspense(<PluginsPage />) : <Navigate to="/home" replace />} />
        <Route path="/plugins/studio" element={SHOW_PLUGINS ? withRouteSuspense(<PluginStudioPage />) : <Navigate to="/home" replace />} />
        <Route path="/plugins/studio/:id" element={SHOW_PLUGINS ? withRouteSuspense(<PluginStudioPage />) : <Navigate to="/home" replace />} />
        <Route path="/plugins/store/:id" element={SHOW_PLUGINS ? withRouteSuspense(<PluginDetailPage />) : <Navigate to="/home" replace />} />
        <Route path="/plugins/:id" element={SHOW_PLUGINS ? withRouteSuspense(<PluginDetailPage />) : <Navigate to="/home" replace />} />
        <Route path="/hot-events" element={LAUNCH_CORE_ONLY ? <Navigate to="/home" replace /> : withRouteSuspense(<HotEventsPage />)} />
        <Route path="/hot-events/:query" element={LAUNCH_CORE_ONLY ? <Navigate to="/home" replace /> : withRouteSuspense(<HotEventDetailPage />)} />
        <Route path="/profile" element={withRouteSuspense(<ProfilePage />)} />
        <Route path="/settings" element={withRouteSuspense(<SettingsPage />)} />
        <Route path="/admin/*" element={canAccessAdmin && !LAUNCH_CORE_ONLY ? withRouteSuspense(<AdminDashboard />) : <Navigate to="/home" replace />} />
      </Route>

      <Route path="/about" element={withRouteSuspense(<About />)} />
      <Route path="/privacy" element={withRouteSuspense(<Privacy />)} />
      <Route path="/terms" element={withRouteSuspense(<Terms />)} />
      <Route path="/help" element={withRouteSuspense(<Help />)} />
      <Route path="/help/contact" element={withRouteSuspense(<Help />)} />
      <Route path="/developers" element={withRouteSuspense(<Developers />)} />
      <Route path="/status" element={withRouteSuspense(<Status />)} />
      <Route path="/redirect" element={withRouteSuspense(<ExternalRedirectPage />)} />
      <Route path="/out" element={<Navigate to={`/redirect${window.location.search || ''}`} replace />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export default AppRoutes;
