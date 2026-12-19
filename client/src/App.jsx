import { Component, lazy } from 'react';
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

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="max-w-md rounded-2xl border border-rule bg-surface p-6 text-center shadow-lg">
            <h1 className="font-display text-xl font-bold text-ink">Something went wrong</h1>
            <p className="mt-2 text-sm text-ink/70">
              An unexpected error occurred while rendering this view. Reload the page to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <p className="text-sm font-medium text-ink/70 animate-pulse">Loading Trade Journal…</p>
      </div>
    );
  }
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <ErrorBoundary>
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
    </ErrorBoundary>
  );
}
