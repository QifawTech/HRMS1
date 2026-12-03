import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import Login from "./pages/auth/Login";
import Unauthorized from "./pages/common/Unauthorized";
import ProtectedRoute from "./routes/ProtectedRoute";

// ============================================
// Lazy-Loaded Manager Pages
// ============================================
const ManagerDashboard = lazy(() => import("./pages/manager/Dashboard"));
const ManagerEmployees = lazy(() => import("./pages/manager/Employees"));
const ManagerDepartments = lazy(() => import("./pages/manager/Departments"));
const ManagerDesignations = lazy(() => import("./pages/manager/Designations"));
const ManagerAttendance = lazy(() => import("./pages/manager/Attendance"));
const ManagerLeaves = lazy(() => import("./pages/manager/LeaveManagement"));
const ManagerPayroll = lazy(() => import("./pages/manager/Payroll"));
const ManagerDocuments = lazy(() => import("./pages/manager/Documents"));
const ManagerAnnouncements = lazy(() => import("./pages/manager/Announcements"));
const ManagerNotifications = lazy(() => import("./pages/manager/Notifications"));
const ManagerReports = lazy(() => import("./pages/manager/Reports"));
const ManagerSettings = lazy(() => import("./pages/manager/Settings"));
const ManagerTasks = lazy(() => import("./pages/manager/Tasks"));
const ManagerResignations = lazy(() => import("./pages/manager/Resignations"));
const ManagerHolidays = lazy(() => import("./pages/manager/Holidays"));
const ManagerProjects = lazy(() => import("./pages/manager/Projects"));
const ManagerComplaints = lazy(() => import("./pages/manager/Complaints"));
const ManagerRequests = lazy(() => import("./pages/manager/Requests"));

// ============================================
// Lazy-Loaded Employee Pages
// ============================================
const EmployeeDashboard = lazy(() => import("./pages/employee/Dashboard"));
const EmployeeProfile = lazy(() => import("./pages/employee/Profile"));
const EmployeeAttendance = lazy(() => import("./pages/employee/Attendance"));
const EmployeeLeaves = lazy(() => import("./pages/employee/Leave"));
const EmployeePayslips = lazy(() => import("./pages/employee/Payslips"));
const EmployeeDocuments = lazy(() => import("./pages/employee/Documents"));
const EmployeeAnnouncements = lazy(() => import("./pages/employee/Announcements"));
const EmployeeNotifications = lazy(() => import("./pages/employee/Notifications"));
const EmployeeSettings = lazy(() => import("./pages/employee/Settings"));
const EmployeeTasks = lazy(() => import("./pages/employee/Tasks"));
const EmployeeResignation = lazy(() => import("./pages/employee/Resignation"));
const EmployeeHolidays = lazy(() => import("./pages/employee/Holidays"));
const EmployeeProjects = lazy(() => import("./pages/employee/Projects"));
const EmployeeComplaints = lazy(() => import("./pages/employee/Complaints"));
const EmployeeRequests = lazy(() => import("./pages/employee/Requests"));

const RouteFallback = () => (
  <div
    style={{
      minHeight: "60vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "'Inter', 'Segoe UI', -apple-system, sans-serif",
      color: "#64748b",
      fontSize: 13.5,
      gap: 10,
    }}
  >
    <div className="spinner-border spinner-border-sm" role="status" />
    <span>Loading module...</span>
  </div>
);

const withManager = (Component) => (
  <ProtectedRoute allowedRole="MANAGER">
    <Component />
  </ProtectedRoute>
);

const withEmployee = (Component) => (
  <ProtectedRoute allowedRole="EMPLOYEE">
    <Component />
  </ProtectedRoute>
);

function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    const cleanSlug = pathname
      .replace(/^\/(manager|employee)\//, "")
      .replace(/\//g, " ")
      .replace(/-/g, " ")
      .trim();
    if (!cleanSlug) {
      document.title = "Employee ERP";
      return;
    }
    const formatted = cleanSlug
      .split(" ")
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
    document.title = `${formatted} | Employee ERP`;
  }, [pathname]);

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* Public Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/unauthorized" element={<Unauthorized />} />

        {/* ============================================
            Manager Routes
            ============================================ */}
        <Route path="/manager/dashboard" element={withManager(ManagerDashboard)} />
        <Route path="/manager/employees" element={withManager(ManagerEmployees)} />
        <Route path="/manager/departments" element={withManager(ManagerDepartments)} />
        <Route path="/manager/designations" element={withManager(ManagerDesignations)} />
        <Route path="/manager/attendance" element={withManager(ManagerAttendance)} />
        <Route path="/manager/leaves" element={withManager(ManagerLeaves)} />
        <Route path="/manager/payroll" element={withManager(ManagerPayroll)} />
        <Route path="/manager/documents" element={withManager(ManagerDocuments)} />
        <Route path="/manager/announcements" element={withManager(ManagerAnnouncements)} />
        <Route path="/manager/notifications" element={withManager(ManagerNotifications)} />
        <Route path="/manager/reports" element={withManager(ManagerReports)} />
        <Route path="/manager/settings" element={withManager(ManagerSettings)} />
        <Route path="/manager/tasks" element={withManager(ManagerTasks)} />
        <Route path="/manager/resignations" element={withManager(ManagerResignations)} />
        <Route path="/manager/complaints" element={withManager(ManagerComplaints)} />
        <Route path="/manager/requests" element={withManager(ManagerRequests)} />
        <Route path="/manager/holidays" element={withManager(ManagerHolidays)} />
        <Route path="/manager/projects" element={withManager(ManagerProjects)} />

        {/* ============================================
            Employee Routes
            ============================================ */}
        <Route path="/employee/dashboard" element={withEmployee(EmployeeDashboard)} />
        <Route path="/employee/profile" element={withEmployee(EmployeeProfile)} />
        <Route path="/employee/attendance" element={withEmployee(EmployeeAttendance)} />
        <Route path="/employee/leaves" element={withEmployee(EmployeeLeaves)} />
        <Route path="/employee/payslips" element={withEmployee(EmployeePayslips)} />
        <Route path="/employee/documents" element={withEmployee(EmployeeDocuments)} />
        <Route path="/employee/announcements" element={withEmployee(EmployeeAnnouncements)} />
        <Route path="/employee/notifications" element={withEmployee(EmployeeNotifications)} />
        <Route path="/employee/settings" element={withEmployee(EmployeeSettings)} />
        <Route path="/employee/tasks" element={withEmployee(EmployeeTasks)} />
        <Route path="/employee/resignation" element={withEmployee(EmployeeResignation)} />
        <Route path="/employee/holidays" element={withEmployee(EmployeeHolidays)} />
        <Route path="/employee/projects" element={withEmployee(EmployeeProjects)} />
        <Route path="/employee/complaints" element={withEmployee(EmployeeComplaints)} />
        <Route path="/employee/requests" element={withEmployee(EmployeeRequests)} />

        {/* Defaults */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  );
}

export default App;