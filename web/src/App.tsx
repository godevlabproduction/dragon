/**
 * App · routing.
 *   /login                       public OTP login
 *   everything else              TrainerGuard -> AppShell -> page
 *
 * Only the pages that exist in Phase A are real (Dashboard). The rest use
 * PagePlaceholder so the whole nav works end-to-end; later phases swap in
 * real page components at the same paths.
 */

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './components/ui';
import TrainerGuard from './guards/TrainerGuard';
import AppShell from './components/layout/AppShell';
import LoginPage from './pages/LoginPage';
import SupportPage from './pages/SupportPage';
import PrivacyPage from './pages/PrivacyPage';
import DeleteAccountPage from './pages/DeleteAccountPage';
import DashboardPage from './pages/DashboardPage';
import ClientsPage from './pages/ClientsPage';
import ClientDetailPage from './pages/ClientDetailPage';
import ExercisesPage from './pages/ExercisesPage';
import ProgramsPage from './pages/ProgramsPage';
import MealPlansPage from './pages/MealPlansPage';
import InboxPage from './pages/InboxPage';
import FeedPage from './pages/FeedPage';
import NotificationsPage from './pages/NotificationsPage';
import SettingsPage from './pages/SettingsPage';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/delete-account" element={<DeleteAccountPage />} />

          <Route element={<TrainerGuard />}>
            <Route element={<AppShell />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/clients" element={<ClientsPage />} />
              <Route path="/clients/:id" element={<ClientDetailPage />} />
              <Route path="/exercises" element={<ExercisesPage />} />
              <Route path="/programs" element={<ProgramsPage />} />
              <Route path="/meal-plans" element={<MealPlansPage />} />
              <Route path="/inbox" element={<InboxPage />} />
              <Route path="/feed" element={<FeedPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
