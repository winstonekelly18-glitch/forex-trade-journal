import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword.jsx';

// Pages inside the app load on demand, so the login screen downloads much less code.
// Dashboard is the biggest one because it brings the charting library with it.
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Calculator = lazy(() => import('./pages/Calculator.jsx'));
const NewTrade = lazy(() => import('./pages/NewTrade.jsx'));
const History = lazy(() => import('./pages/History.jsx'));
const TradeDetail = lazy(() => import('./pages/TradeDetail.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const Chatbot = lazy(() => import('./pages/Chatbot.jsx'));
const Calendar = lazy(() => import('./pages/Calendar.jsx'));

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="p-6">Loading…</p>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="calendar" element={<Calendar />} />
        <Route path="calculator" element={<Calculator />} />
        <Route path="trades" element={<History />} />
        <Route path="trades/new" element={<NewTrade />} />
        <Route path="trades/:id" element={<TradeDetail />} />
        <Route path="assistant" element={<Chatbot />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
