import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { TopNav } from './components/C-top-nav';

// Screens
import { LoginScreen } from './screens/S-01-Login';
import { CaseListScreen } from './screens/S-02-CaseList';
import { NewCaseScreen } from './screens/S-03-NewCase';
import { CaseResultScreen } from './screens/S-04-CaseResult';
import { ProvenanceScreen } from './screens/S-05-Provenance';
import { IntegrityScreen } from './screens/S-06-Integrity';
import { AgentLogsScreen } from './screens/S-07-AgentLogs';
import { AdminUsersScreen } from './screens/S-08-AdminUsers';
import { ErrorScreen } from './screens/S-11-Error';
import { AboutScreen } from './screens/S-12-About';

// Protected layout with TopNav
const AppLayout: React.FC = () => {
  const { isAuthenticated, ready } = useAuth();
  const location = useLocation();

  if (!ready) {
    return <div className="p-16 text-center text-text-muted">Restauration de la session...</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopNav />
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="py-4 text-center text-xs text-text-muted border-t border-border bg-surface">
        <span>SAAMSTIAHF · Système Agentique d'Analyse Médicale Sécurisée & Traçable par IA et Hyperledger Fabric · 2026</span>
      </footer>
    </div>
  );
};

// Admin route guard
const AdminGuard: React.FC = () => {
  const { role } = useAuth();
  if (role !== 'admin') {
    return <ErrorScreen code={403} message="Cette page nécessite des privilèges Administrateur." />;
  }
  return <Outlet />;
};

// Operator route guard (disallows auditor from creating cases)
const OperatorGuard: React.FC = () => {
  const { role } = useAuth();
  if (role === 'auditor') {
    return <ErrorScreen code={403} message="Les auditeurs ne sont pas autorisés à créer de nouveaux cas." />;
  }
  return <Outlet />;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginScreen />} />

          {/* Protected Application Routes */}
          <Route element={<AppLayout />}>
            <Route path="/" element={<Navigate to="/cases" replace />} />
            <Route path="/cases" element={<CaseListScreen />} />

            <Route element={<OperatorGuard />}>
              <Route path="/cases/new" element={<NewCaseScreen />} />
            </Route>

            <Route path="/cases/:caseRef" element={<CaseResultScreen />} />
            <Route path="/cases/:caseRef/provenance" element={<ProvenanceScreen />} />
            <Route path="/cases/:caseRef/integrity" element={<IntegrityScreen />} />
            <Route path="/cases/:caseRef/logs" element={<AgentLogsScreen />} />

            <Route element={<AdminGuard />}>
              <Route path="/admin/users" element={<AdminUsersScreen />} />
            </Route>

            <Route path="/about" element={<AboutScreen />} />
            <Route path="/error/:code" element={<ErrorScreen />} />
          </Route>

          <Route path="*" element={<ErrorScreen code={404} />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};
