// src/App.tsx
import React, { useEffect } from 'react';
import { Routes, Route, Navigate, Outlet } from 'react-router-dom';
import {
  getStorageItem,
  STORAGE_KEYS,
} from './lib/localStorage';
import { sessionService } from './lib/sessionService';

// --- Core Pages ---
import HomePage from './pages/HomePage';

// --- Staff Portal (Logsheet) ---
import Dashboard from './pages/Logsheet/Dashboard';
import JobDetail from './pages/Logsheet/JobDetail';
import ContractDetail from './pages/Logsheet/ContractDetail';
import NewJob from './pages/Logsheet/NewJob';
import NotFound from './pages/Logsheet/NotFound';

// --- Management Portal ---
import ManagementLayout from './pages/Management/Layout';
import ManagementDashboard from './pages/Management/Dashboard';
import ManagementSettings from './pages/Management/ManagementSettings';

// Console Components
import RMLogbook from './pages/Management/RMLogbook';
import ConsoleWorkerbook from './pages/Management/ConsoleWorkerbook';
import WorkerbookDay from './pages/Management/WorkerbookDay';
import ContDetail from './pages/Management/ContDetail';
import PayoutContractor from './pages/Management/PayoutContractor';
import ConsoleMasterBookings from './pages/Management/ConsoleMasterBookings';
import ConsoleMapAssignments from './pages/Management/ConsoleMapAssignments';
import PayoutToday from './pages/Management/PayoutToday';

// Admin Panel Components
import AdminConsoleManagement from './pages/Management/AdminConsoleManagement';
import AdminConsoleProfileDetail from './pages/Management/AdminConsoleProfileDetail';
import AdminEditSeason from './pages/Management/AdminEditSeason';
import AdminUserManagement from './pages/Management/AdminUserManagement';
import AdminUserPermissions from './pages/Management/AdminUserPermissions';
import AdminBookingsAndTerritory from './pages/Management/AdminBookingsAndTerritory';
import AdminReset from './pages/Management/AdminReset';

// --- Route Components ---
const PrivateRoute = ({ children }: { children: React.ReactNode }) => {
  const contractor = getStorageItem(STORAGE_KEYS.CONTRACTOR, null);
  const activeCart = getStorageItem(STORAGE_KEYS.ACTIVE_CART, null);
  return contractor || activeCart ? <>{children}</> : <Navigate to="/" replace />;
};

const ManagementPrivateRoute = ({ children }: { children: React.ReactNode }) => {
  const managementUser = getStorageItem(STORAGE_KEYS.ACTIVE_MANAGEMENT_USER, null);
  return managementUser ? <>{children}</> : <Navigate to="/" replace />;
};

function App() {
  // Initialize App Logic (Master User Check, Daily Rollover)
  useEffect(() => {
    sessionService.initialize();
  }, []);

  return (
    <Routes>
      <Route path="/" element={<HomePage />} />

      <Route path="/logsheet" element={<PrivateRoute><Outlet /></PrivateRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="job/:jobId" element={<JobDetail />} />
        <Route path="contract/:jobId" element={<ContractDetail />} />
        <Route path="new" element={<NewJob />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="/console" element={<ManagementPrivateRoute><ManagementLayout /></ManagementPrivateRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<ManagementDashboard />} />
        <Route path="settings" element={<ManagementSettings />} />
        <Route path="rm-logbook" element={<RMLogbook />} />
        
        <Route path="workerbook/:consoleProfileId" element={<ConsoleWorkerbook />} />
        <Route path="workerbook/:consoleProfileId/day/:date" element={<WorkerbookDay />} />
        <Route path="workerbook/:consoleProfileId/detail/:workerId" element={<ContDetail />} />
        <Route path="workerbook/:consoleProfileId/payout/contractor/:contractorId" element={<PayoutContractor />} />
        <Route path="workerbook/:consoleProfileId/payout/today" element={<PayoutToday />} />
        <Route path="master-bookings/:consoleProfileId" element={<ConsoleMasterBookings />} />
        <Route path="map-assignments/:consoleProfileId" element={<ConsoleMapAssignments />} />

        <Route path="admin/consoles" element={<AdminConsoleManagement />} />
        <Route path="admin/consoles/:profileId" element={<AdminConsoleProfileDetail />} />
        <Route path="admin/consoles/:profileId/edit-season/:seasonHardcodedId" element={<AdminEditSeason />} />
        <Route path="admin/users" element={<AdminUserManagement />} />
        <Route path="admin/users/:userId" element={<AdminUserPermissions />} />
        <Route path="admin/territory" element={<AdminBookingsAndTerritory />} />
        <Route path="admin/bookings-and-territory" element={<AdminBookingsAndTerritory />} />
        <Route path="admin/reset" element={<AdminReset />} />
        
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;