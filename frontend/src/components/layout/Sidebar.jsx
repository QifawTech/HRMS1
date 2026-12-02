import { useState, useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  Building2,
  Briefcase,
  Clock,
  CalendarDays,
  Wallet,
  FileText,
  Megaphone,
  Bell,
  BarChart3,
  Settings as SettingsIcon,
  User,
  Calendar,
  Receipt,
  FolderOpen,
  ClipboardList,
  UserMinus,
  FolderKanban,
  MessageSquareWarning,
  Send,
  X,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import * as resignApi from "../../api/resignationApi";
import * as leaveApi from "../../api/leaveApi";
import * as wfhApi from "../../api/wfhApi";

const FONT = "'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif";

const managerLinks = [
  { to: "/manager/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { to: "/manager/employees", label: "Employees", Icon: Users },
  { to: "/manager/departments", label: "Departments", Icon: Building2 },
  { to: "/manager/designations", label: "Designations", Icon: Briefcase },
  { to: "/manager/attendance", label: "Attendance", Icon: Clock },
  {
    to: "/manager/requests",
    label: "Requests",
    Icon: Send,
    badgeKey: "requests",
  },
  { to: "/manager/holidays", label: "Holidays", Icon: Calendar },
  { to: "/manager/payroll", label: "Payroll", Icon: Wallet },
  { to: "/manager/documents", label: "Documents", Icon: FileText },
  { to: "/manager/announcements", label: "Announcements", Icon: Megaphone },
  { to: "/manager/notifications", label: "Notifications", Icon: Bell },
  { to: "/manager/reports", label: "Reports", Icon: BarChart3 },
  // { to: "/manager/settings", label: "Settings", Icon: SettingsIcon },
  { to: "/manager/tasks", label: "Tasks", Icon: ClipboardList },
  { to: "/manager/projects", label: "Projects", Icon: FolderKanban },
  { to: "/manager/complaints", label: "Complaints", Icon: MessageSquareWarning },
  
  {
    to: "/manager/resignations",
    label: "Resignations",
    Icon: UserMinus,
    badgeKey: "resignations",
  },
  { to: "/manager/settings", label: "Settings", Icon: SettingsIcon },
];

const employeeLinks = [
  { to: "/employee/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { to: "/employee/profile", label: "My Profile", Icon: User },
  { to: "/employee/attendance", label: "My Attendance", Icon: Clock },
  {
    to: "/employee/requests",
    label: "Requests",
    Icon: Send,
    badgeKey: "requests",
  },
  { to: "/employee/payslips", label: "My Payslips", Icon: Receipt },
  { to: "/employee/documents", label: "My Documents", Icon: FolderOpen },
  { to: "/employee/announcements", label: "Announcements", Icon: Megaphone },
  { to: "/employee/notifications", label: "Notifications", Icon: Bell },
  { to: "/employee/settings", label: "Settings", Icon: SettingsIcon },
  { to: "/employee/tasks", label: "My Tasks", Icon: ClipboardList },
  { to: "/employee/resignation", label: "Resignation", Icon: UserMinus },
  { to: "/employee/projects", label: "My Projects", Icon: FolderKanban },
  { to: "/employee/complaints", label: "My Complaints", Icon: MessageSquareWarning },
];

const Sidebar = ({ open, role, onClose }) => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const links = role === "MANAGER" ? managerLinks : employeeLinks;

  const scrollRef = useRef(null);
  const [stayMinimized, setStayMinimized] = useState(!open);
  const prevOpenRef = useRef(open);

  useEffect(() => {
    if (prevOpenRef.current !== open) {
      setStayMinimized(!open);
      prevOpenRef.current = open;
    }
  }, [open]);

  useEffect(() => {
    if (stayMinimized && window.innerWidth > 992) {
      setStayMinimized(true);
    }
  }, [pathname, stayMinimized]);

  const isMinimized = !open || stayMinimized;

  const [badges, setBadges] = useState({
    resignations: 0,
    leaves: 0,
    requests: 0,
  });

  useEffect(() => {
    const fetchBadges = async () => {
      if (role === "MANAGER") {
        const [resignRes, leaveRes, wfhRes] = await Promise.allSettled([
          resignApi.getResignationStats(),
          leaveApi.getLeaveStats
            ? leaveApi.getLeaveStats()
            : Promise.resolve({ data: {} }),
          wfhApi.getAllWfhRequests
            ? wfhApi.getAllWfhRequests({ status: "Pending" })
            : Promise.resolve({ data: [] }),
        ]);

        const pendingLeaves =
          leaveRes.status === "fulfilled"
            ? leaveRes.value.data?.pending || 0
            : 0;
        const pendingWfh =
          wfhRes.status === "fulfilled" && Array.isArray(wfhRes.value.data)
            ? wfhRes.value.data.length
            : 0;

        setBadges({
          resignations:
            resignRes.status === "fulfilled"
              ? resignRes.value.data?.pending || 0
              : 0,
          leaves: pendingLeaves,
          requests: pendingWfh + pendingLeaves,
        });
      } else {
        const [myWfhRes, myLeaveRes] = await Promise.allSettled([
          wfhApi.getMyWfhRequests
            ? wfhApi.getMyWfhRequests()
            : Promise.resolve({ data: [] }),
          leaveApi.getMyLeaves
            ? leaveApi.getMyLeaves()
            : Promise.resolve({ data: [] }),
        ]);

        const pendingWfh =
          myWfhRes.status === "fulfilled" && Array.isArray(myWfhRes.value.data)
            ? myWfhRes.value.data.filter((r) => r.status === "Pending").length
            : 0;
        const pendingLeaves =
          myLeaveRes.status === "fulfilled" &&
          Array.isArray(myLeaveRes.value.data)
            ? myLeaveRes.value.data.filter((l) => l.status === "Pending").length
            : 0;

        setBadges((prev) => ({
          ...prev,
          requests: pendingWfh + pendingLeaves,
        }));
      }
    };

    fetchBadges();
    const t = setInterval(fetchBadges, 30000);
    return () => clearInterval(t);
  }, [role]);

  const handleLinkClick = () => {
    if (window.innerWidth <= 992 && onClose) {
      onClose();
    } else {
      if (isMinimized) {
        setStayMinimized(true);
      }
      if (scrollRef.current) {
        const scrollPos = scrollRef.current.scrollTop;
        sessionStorage.setItem("sidebarScrollPos", scrollPos);
      }
    }
  };

  useEffect(() => {
    if (scrollRef.current) {
      const savedPos = sessionStorage.getItem("sidebarScrollPos");
      if (savedPos) {
        scrollRef.current.scrollTop = parseInt(savedPos);
      }
    }
  }, [links]);

  return (
    <>
      <style>{`
        .erp-sidebar.erp-sidebar-rail {
          transition: width 0.22s cubic-bezier(0.22, 1, 0.36, 1),
                      min-width 0.22s cubic-bezier(0.22, 1, 0.36, 1),
                      max-width 0.22s cubic-bezier(0.22, 1, 0.36, 1),
                      padding 0.22s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .erp-sidebar.erp-sidebar-rail .erp-sidebar-icon-wrap {
          transition: transform 0.16s ease;
        }
        .erp-sidebar.erp-sidebar-rail .erp-sidebar-link:hover .erp-sidebar-icon-wrap {
          transform: scale(1.05);
        }
        .erp-sidebar.erp-sidebar-rail .erp-sidebar-label {
          opacity: 1;
          transition: opacity 0.16s ease, max-width 0.2s cubic-bezier(0.22, 1, 0.36, 1);
        }

        @media (min-width: 993px) {
          .erp-sidebar.erp-sidebar-rail.closed {
            display: flex !important;
            flex-direction: column;
            align-items: center;
            width: 68px !important;
            min-width: 68px !important;
            max-width: 68px !important;
            padding: 10px 0 !important;
            overflow-x: hidden;
          }
          .erp-sidebar.erp-sidebar-rail.closed .erp-sidebar-nav {
            width: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 3px;
          }
          .erp-sidebar.erp-sidebar-rail.closed .erp-sidebar-nav li {
            width: 100%;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 40px !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .erp-sidebar.erp-sidebar-rail.closed .erp-sidebar-link,
          .erp-sidebar.erp-sidebar-rail.closed .erp-sidebar-link.active {
            width: 38px !important;
            height: 38px !important;
            min-width: 38px !important;
            max-width: 38px !important;
            min-height: 38px !important;
            max-height: 38px !important;
            padding: 0 !important;
            margin: 0 auto !important;
            gap: 0 !important;
            justify-content: center !important;
            align-items: center !important;
            border-radius: 10px !important;
            position: relative;
            box-shadow: none !important;
            transition: background-color 0.16s ease, color 0.16s ease;
          }
          .erp-sidebar.erp-sidebar-rail.closed .erp-sidebar-link:hover {
            background: rgba(79, 70, 229, 0.08);
          }
          .erp-sidebar.erp-sidebar-rail.closed .erp-sidebar-label {
            display: none !important;
          }
          .erp-sidebar.erp-sidebar-rail.closed .erp-sidebar-badge-count {
            display: none !important;
          }
          .erp-sidebar.erp-sidebar-rail.closed .erp-sidebar-badge-dot {
            display: block !important;
            position: absolute;
            top: 5px;
            right: 5px;
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: #dc2626;
          }
        }
        .erp-sidebar-badge-dot {
          display: none;
        }
      `}</style>

      <aside
        className={`erp-sidebar erp-sidebar-rail ${isMinimized ? "closed" : ""}`}
        style={{ fontFamily: FONT }}
        ref={scrollRef}
      >
        {/* Mobile Drawer Header */}
        <div className="erp-sidebar-mobile-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: "#4f46e5",
                color: "white",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: 13,
              }}
            >
              ERP
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14, color: "#111827", lineHeight: 1.2 }}>
                {role === "MANAGER" ? "Admin Portal" : "Employee Portal"}
              </div>
              <div style={{ fontSize: 11, color: "#6b7280" }}>
                {user?.first_name ? `${user.first_name} ${user.last_name || ""}` : "Navigation Menu"}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="erp-sidebar-close-btn"
            onClick={onClose}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <ul className="erp-sidebar-nav" style={{ padding: 0, margin: 0, listStyle: "none" }}>
          {links.map(({ to, label, Icon, badgeKey }) => {
            const badgeCount = badgeKey ? badges[badgeKey] || 0 : 0;
            return (
              <li key={to} style={{ margin: 0, padding: 0 }}>
                <NavLink
                  to={to}
                  className={({ isActive }) =>
                    `erp-sidebar-link ${isActive ? "active" : ""}`
                  }
                  onClick={handleLinkClick}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    fontFamily: FONT,
                    fontSize: 14,
                    whiteSpace: "nowrap",
                    boxSizing: "border-box",
                    height: 44,
                    textDecoration: "none",
                  }}
                >
                  <div
                    className="erp-sidebar-icon-wrap"
                    style={{ width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
                  >
                    <Icon size={18} />
                  </div>

                  <span
                    className="erp-sidebar-label"
                    style={{
                      flex: 1,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      display: "flex",
                      alignItems: "center",
                      fontSize: 14,
                    }}
                  >
                    {label}
                  </span>

                  {badgeCount > 0 && (
                    <>
                      <span
                        className="erp-sidebar-badge-count"
                        style={{
                          background: badgeKey === "requests" ? "#4f46e5" : "#dc2626",
                          color: "white",
                          fontSize: 10,
                          fontWeight: 700,
                          padding: "2px 7px",
                          borderRadius: 10,
                          minWidth: 18,
                          textAlign: "center",
                          lineHeight: 1.4,
                          flexShrink: 0,
                        }}
                      >
                        {badgeCount > 99 ? "99+" : badgeCount}
                      </span>
                      <span className="erp-sidebar-badge-dot" />
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </aside>
    </>
  );
};

export default Sidebar;