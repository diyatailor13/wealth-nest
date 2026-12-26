import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import WealthNestLayout from './components/WealthNestLayout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import MembersPage from './pages/MembersPage.jsx';
import CompaniesPage from './pages/CompaniesPage.jsx';
import FdFormPage from './pages/FdFormPage.jsx';
import FdListPage from './pages/FdListPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<WealthNestLayout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/fds" element={<FdListPage />} />
            <Route path="/fds/new" element={<FdFormPage />} />
            <Route path="/fds/:id/edit" element={<FdFormPage />} />
            <Route path="/members" element={<MembersPage />} />
            <Route path="/companies" element={<CompaniesPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
