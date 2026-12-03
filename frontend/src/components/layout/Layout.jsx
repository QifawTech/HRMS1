import { useState, useEffect, useCallback } from "react";
import Navbar from "./Navbar";
import Sidebar from "./Sidebar";
import { useAuth } from "../../hooks/useAuth";

const DESKTOP_BREAKPOINT = 992;

const Layout = ({ children }) => {
  const { role } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window !== "undefined" && window.innerWidth > DESKTOP_BREAKPOINT
  );

  useEffect(() => {
    let wasDesktop =
      typeof window !== "undefined" && window.innerWidth > DESKTOP_BREAKPOINT;

    const handleResize = () => {
      const isDesktop = window.innerWidth > DESKTOP_BREAKPOINT;
      if (isDesktop !== wasDesktop) {
        wasDesktop = isDesktop;
        setSidebarOpen(isDesktop);
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev);
  }, []);

  const closeSidebarOnMobile = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth <= DESKTOP_BREAKPOINT) {
      setSidebarOpen(false);
    }
  }, []);

  const closeOverlay = useCallback(() => {
    setSidebarOpen(false);
  }, []);

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--bg)" }}>
      <Navbar onToggleSidebar={toggleSidebar} />

      <div className="erp-layout">
        <Sidebar
          open={sidebarOpen}
          role={role}
          onClose={closeSidebarOnMobile}
        />

        {/* Mobile overlay */}
        {sidebarOpen && (
          <div
            className="erp-sidebar-overlay"
            onClick={closeOverlay}
          />
        )}

        <main className="erp-main">{children}</main>
      </div>
    </div>
  );
};

export default Layout;