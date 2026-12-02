import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RouterProvider, useRouter } from './context/RouterContext';
import { LandingPage } from './pages/LandingPage';
import { AboutPage, FeaturesPage, HowItWorksPage, ContactPage } from './pages/PublicInfoPages';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { FarmerDashboardPage } from './pages/FarmerDashboardPage';
import { FarmManagementPage } from './pages/FarmManagementPage';
import { SmartSprayLoggerPage } from './pages/SmartSprayLoggerPage';
import { PhiCalculatorPage } from './pages/PhiCalculatorPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { MrlCompliancePage } from './pages/MrlCompliancePage';
import { SmartExportGatePage } from './pages/SmartExportGatePage';
import { LaboratoryDashboardPage } from './pages/LaboratoryDashboardPage';
import { QrTraceabilityManagePage, PublicBatchTracePage } from './pages/QrTraceabilityPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { NotificationsPage, UserProfilePage } from './pages/ProfileNotificationsPages';

function ProtectedRoute({
  children,
  allowedRoles,
}: {
  children: React.ReactNode;
  allowedRoles?: Array<'FARMER' | 'EXPORTER' | 'LABORATORY' | 'ADMIN'>;
}) {
  const { user, loading } = useAuth();
  const { path, navigate } = useRouter();

  React.useEffect(() => {
    if (!loading && !user && path !== '/login') {
      navigate('/login');
    }
  }, [loading, user, path, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center space-y-3">
          <h2 className="text-lg font-bold text-slate-900 font-display">Role Access Restricted</h2>
          <p className="text-sm text-slate-600">
            Your signed-in role ({user.role}) does not have permission to open this workspace.
          </p>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="rounded-lg bg-green-800 px-4 py-2 text-sm font-semibold text-white hover:bg-green-900"
          >
            Return to Your Dashboard
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

function AppRoutes() {
  const { path } = useRouter();
  const { user } = useAuth();

  // Public Batch QR Traceability Route: /trace/:batchId
  if (path.startsWith('/trace/')) {
    const batchId = decodeURIComponent(path.slice('/trace/'.length));
    return <PublicBatchTracePage batchId={batchId} />;
  }
  if (path === '/trace') {
    return <PublicBatchTracePage batchId="BTH-KND-GIN-2026-001" />;
  }

  switch (path) {
    case '/':
      return <LandingPage />;
    case '/about':
      return <AboutPage />;
    case '/features':
      return <FeaturesPage />;
    case '/how-it-works':
      return <HowItWorksPage />;
    case '/contact':
      return <ContactPage />;
    case '/login':
      return <LoginPage />;
    case '/register':
      return <RegisterPage />;
    case '/mrl-checker':
      return <MrlCompliancePage />;
    case '/dashboard':
      return (
        <ProtectedRoute>
          {user?.role === 'LABORATORY' ? (
            <LaboratoryDashboardPage />
          ) : user?.role === 'ADMIN' ? (
            <AdminDashboardPage />
          ) : (
            <FarmerDashboardPage />
          )}
        </ProtectedRoute>
      );
    case '/farmer':
      return (
        <ProtectedRoute allowedRoles={['FARMER', 'ADMIN']}>
          <FarmerDashboardPage />
        </ProtectedRoute>
      );
    case '/exporter':
      return (
        <ProtectedRoute allowedRoles={['EXPORTER', 'ADMIN']}>
          <SmartExportGatePage />
        </ProtectedRoute>
      );
    case '/farms':
      return (
        <ProtectedRoute allowedRoles={['FARMER', 'ADMIN']}>
          <FarmManagementPage />
        </ProtectedRoute>
      );
    case '/spray-logger':
      return (
        <ProtectedRoute allowedRoles={['FARMER', 'ADMIN']}>
          <SmartSprayLoggerPage />
        </ProtectedRoute>
      );
    case '/phi-calculator':
      return (
        <ProtectedRoute allowedRoles={['FARMER', 'EXPORTER', 'ADMIN']}>
          <PhiCalculatorPage />
        </ProtectedRoute>
      );
    case '/ai-assistant':
      return (
        <ProtectedRoute>
          <AiAssistantPage />
        </ProtectedRoute>
      );
    case '/export-gate':
      return (
        <ProtectedRoute allowedRoles={['EXPORTER', 'ADMIN']}>
          <SmartExportGatePage />
        </ProtectedRoute>
      );
    case '/laboratory':
      return (
        <ProtectedRoute allowedRoles={['LABORATORY', 'ADMIN']}>
          <LaboratoryDashboardPage />
        </ProtectedRoute>
      );
    case '/qr-traceability':
      return (
        <ProtectedRoute>
          <QrTraceabilityManagePage />
        </ProtectedRoute>
      );
    case '/admin':
      return (
        <ProtectedRoute allowedRoles={['ADMIN']}>
          <AdminDashboardPage />
        </ProtectedRoute>
      );
    case '/notifications':
      return (
        <ProtectedRoute>
          <NotificationsPage />
        </ProtectedRoute>
      );
    case '/profile':
      return (
        <ProtectedRoute>
          <UserProfilePage />
        </ProtectedRoute>
      );
    default:
      return <LandingPage />;
  }
}

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider>
        <AppRoutes />
      </RouterProvider>
    </AuthProvider>
  );
}
