import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Sidebar from './components/Sidebar';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import Panels from './pages/Panels';
import Readings from './pages/Readings';
import Energy from './pages/Energy';
import Weather from './pages/Weather';
import Financial from './pages/Financial';
import Faults from './pages/Faults';
import Maintenance from './pages/Maintenance';
import Reports from './pages/Reports';
import Notifications from './pages/Notifications';
import { HealthScore, CleaningImpact, FuturePrediction, FaultExplain, MaintenanceProof, InvestmentCalc, PanelReport } from './pages/Insights';

function Protected({ children }) {
  const { user, checking } = useAuth();
  if (checking) return <p className="empty center">Checking your session…</p>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const { user, checking } = useAuth();
  if (checking) return <p className="empty center">Checking your session…</p>;

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  const page = (el) => <Protected>{el}</Protected>;
  return (
    <div className="shell">
      <Sidebar />
      <main className="main">
        <Routes>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/" element={page(<Dashboard />)} />
          <Route path="/installations" element={page(<Panels />)} />
          <Route path="/readings" element={page(<Readings />)} />
          <Route path="/energy" element={page(<Energy />)} />
          <Route path="/weather" element={page(<Weather />)} />
          <Route path="/financial" element={page(<Financial />)} />
          <Route path="/faults" element={page(<Faults />)} />
          <Route path="/maintenance" element={page(<Maintenance />)} />
          <Route path="/reports" element={page(<Reports />)} />
          <Route path="/panel-report" element={page(<PanelReport />)} />
          <Route path="/health" element={page(<HealthScore />)} />
          <Route path="/cleaning-impact" element={page(<CleaningImpact />)} />
          <Route path="/prediction" element={page(<FuturePrediction />)} />
          <Route path="/fault-explain" element={page(<FaultExplain />)} />
          <Route path="/proof" element={page(<MaintenanceProof />)} />
          <Route path="/invest" element={page(<InvestmentCalc />)} />
          <Route path="/notifications" element={page(<Notifications />)} />
          <Route path="*" element={<p className="empty">This page doesn’t exist. Use the menu on the left.</p>} />
        </Routes>
      </main>
    </div>
  );
}
