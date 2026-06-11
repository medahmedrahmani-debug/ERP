import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { LoginPage } from './features/auth/LoginPage';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { TiersListPage } from './features/tiers/pages/TiersListPage';
import { TierDetailPage } from './features/tiers/pages/TierDetailPage';
import { ProjectsListPage } from './features/projects/pages/ProjectsListPage';
import { ProjectDetailPage } from './features/projects/pages/ProjectDetailPage';
import { EmployeesListPage } from './features/hr/pages/EmployeesListPage';
import { EmployeeDetailPage } from './features/hr/pages/EmployeeDetailPage';
import { AttendancePage } from './features/attendance/pages/AttendancePage';
import { AttendanceFormPage } from './features/attendance/pages/AttendanceFormPage';
import { EquipmentListPage } from './features/equipment/pages/EquipmentListPage';
import { EquipmentDetailPage } from './features/equipment/pages/EquipmentDetailPage';
import { StockBasePage } from './features/stock/pages/StockBasePage';
import { ExpensesListPage } from './features/expenses/pages/ExpensesListPage';
import { PurchasesPage } from './features/purchases/pages/PurchasesPage';

// Placeholder pour le Dashboard
const Dashboard = () => (
  <div className="bg-white rounded-lg shadow p-6">
    <h3 className="text-lg font-medium text-gray-900">Bienvenue sur l'ERP BTP</h3>
    <p className="mt-2 text-gray-500">Sélectionnez un module dans la barre latérale pour commencer.</p>
  </div>
);

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { session, profile, isLoading, error } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        <p className="mt-4 text-gray-500">Chargement de votre session...</p>
      </div>
    );
  }

  if (!session || !profile) {
    return <Navigate to="/login" replace />;
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white p-8 rounded-lg shadow max-w-md w-full text-center">
          <div className="text-red-500 mb-4">
            <svg className="w-16 h-16 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Accès refusé</h2>
          <p className="text-gray-600">{error}</p>
          <a href="/login" className="mt-6 inline-block bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">Retour à la connexion</a>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

function AppRoutes() {
  const { session, profile, isLoading } = useAuth();
  
  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <Routes>
      <Route 
        path="/login" 
        element={(!session || !profile) ? <LoginPage /> : <Navigate to="/" replace />} 
      />
      
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="tiers" element={<TiersListPage />} />
        <Route path="tiers/:id" element={<TierDetailPage />} />
        <Route path="projects" element={<ProjectsListPage />} />
        <Route path="projects/:id" element={<ProjectDetailPage />} />
        <Route path="rh/employees" element={<EmployeesListPage />} />
        <Route path="rh/employees/:id" element={<EmployeeDetailPage />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="attendance/:id" element={<AttendanceFormPage />} />
        <Route path="equipment" element={<EquipmentListPage />} />
        <Route path="equipment/:id" element={<EquipmentDetailPage />} />
        <Route path="stock" element={<StockBasePage />} />
        <Route path="expenses" element={<ExpensesListPage />} />
        <Route path="purchases" element={<PurchasesPage />} />
        <Route path="*" element={<div className="p-4">Module en construction (404)...</div>} />
      </Route>
    </Routes>
  );
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <AppRoutes />
      </Router>
    </AuthProvider>
  );
}

export default App;
