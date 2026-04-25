import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import HostDetail from './pages/HostDetail';
import Alerts from './pages/Alerts';
import AlertRules from './pages/AlertRules';
import HostGroups from './pages/HostGroups';
import Services from './pages/Services';

function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="hosts/:id" element={<HostDetail />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="alert-rules" element={<AlertRules />} />
        <Route path="host-groups" element={<HostGroups />} />
        <Route path="services" element={<Services />} />
      </Route>
    </Routes>
  );
}

export default App;
