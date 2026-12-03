import { useState, useEffect } from "react";
import { Menu, LogOut } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import NotificationBell from "../common/NotificationBell";
import * as apiUrlModule from "../../utils/apiUrl";

const FONT = "'Inter', 'Segoe UI', -apple-system, sans-serif";

const resolveAvatarUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    /^https?:\/\//i.test(trimmed)
  ) {
    return trimmed;
  }
  if (typeof apiUrlModule.getFullFileUrl === "function") {
    return apiUrlModule.getFullFileUrl(trimmed);
  }
  return trimmed;
};

const extractProfilePic = (obj, depth = 0) => {
  if (!obj || typeof obj !== "object" || depth > 4) return "";
  const directKeys = [
    "profile_picture_url",
    "profile_pic",
    "profilePictureUrl",
    "profilePicture",
    "avatar_url",
    "avatar",
    "photo_url",
    "photo",
    "profile_image",
    "image_url",
    "company_logo_url",
    "logo_url",
  ];
  for (const k of directKeys) {
    if (typeof obj[k] === "string" && obj[k].trim()) {
      return obj[k].trim();
    }
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === "object") {
      const found = extractProfilePic(val, depth + 1);
      if (found) return found;
    }
  }
  return "";
};

const extractCompanyName = (obj, depth = 0) => {
  if (!obj || typeof obj !== "object" || depth > 4) return "";
  const keys = ["company_name", "companyName"];
  for (const k of keys) {
    if (typeof obj[k] === "string" && obj[k].trim()) {
      return obj[k].trim();
    }
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === "object") {
      const found = extractCompanyName(val, depth + 1);
      if (found) return found;
    }
  }
  return "";
};

const Navbar = ({ onToggleSidebar }) => {
  const { user, logout } = useAuth();
  const [imgError, setImgError] = useState(false);
  const [localProfilePic, setLocalProfilePic] = useState("");
  const [companyName, setCompanyName] = useState("");

  useEffect(() => {
    const syncFromStorage = () => {
      try {
        const storedCompany =
          localStorage.getItem("company_name") ||
          localStorage.getItem("companyName") ||
          "";
        if (storedCompany.trim()) {
          setCompanyName(storedCompany.trim());
        } else {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key) continue;
            const raw = localStorage.getItem(key);
            if (!raw || (!raw.startsWith("{") && !raw.startsWith("["))) continue;
            try {
              const parsed = JSON.parse(raw);
              const cName = extractCompanyName(parsed);
              if (cName) {
                setCompanyName(cName);
                break;
              }
            } catch {}
          }
        }

        const directPic =
          localStorage.getItem("profile_picture_url") ||
          localStorage.getItem("profile_pic") ||
          localStorage.getItem("userAvatar") ||
          "";
        if (directPic) {
          setLocalProfilePic(directPic);
          return;
        }
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key) continue;
          const raw = localStorage.getItem(key);
          if (!raw || (!raw.startsWith("{") && !raw.startsWith("["))) continue;
          try {
            const parsed = JSON.parse(raw);
            const pic = extractProfilePic(parsed);
            if (pic) {
              setLocalProfilePic(pic);
              return;
            }
          } catch {}
        }
        setLocalProfilePic("");
      } catch {}
    };

    syncFromStorage();
    window.addEventListener("storage", syncFromStorage);
    window.addEventListener("profileUpdated", syncFromStorage);
    window.addEventListener("userUpdated", syncFromStorage);
    window.addEventListener("companyUpdated", syncFromStorage);
    const interval = setInterval(syncFromStorage, 1000);

    return () => {
      window.removeEventListener("storage", syncFromStorage);
      window.removeEventListener("profileUpdated", syncFromStorage);
      window.removeEventListener("userUpdated", syncFromStorage);
      window.removeEventListener("companyUpdated", syncFromStorage);
      clearInterval(interval);
    };
  }, []);

  const rawPic = localProfilePic || extractProfilePic(user);
  const avatarSrc = resolveAvatarUrl(rawPic);

  useEffect(() => {
    setImgError(false);
  }, [avatarSrc]);

  const isManager =
    String(user?.role || "").toUpperCase() === "MANAGER" ||
    String(user?.user_type || "").toUpperCase() === "MANAGER" ||
    Boolean(companyName);

  const initials =
    `${user?.first_name?.[0] || ""}${user?.last_name?.[0] || ""}`.toUpperCase() ||
    "U";
  const employeeFullName =
    `${user?.first_name || ""} ${user?.last_name || ""}`.trim() || "User";

  const displayTopName = isManager
    ? companyName || extractCompanyName(user) || employeeFullName
    : employeeFullName;

  const showImage = Boolean(avatarSrc) && !imgError;

  return (
    <>
      <style>{`
        .erp-top-navbar {
          font-family: ${FONT};
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          padding: 0 22px;
          min-height: 62px;
          position: sticky;
          top: 0;
          z-index: 1030;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          box-shadow: 0 4px 16px rgba(15, 23, 42, 0.12);
          backdrop-filter: blur(10px);
        }
        .erp-top-left {
          display: flex;
          align-items: center;
          gap: 14px;
          min-width: 0;
        }
        .erp-top-hamburger {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: inherit;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.18s ease, border-color 0.18s ease, transform 0.16s ease;
        }
        .erp-top-hamburger:hover {
          background: rgba(255, 255, 255, 0.14);
          border-color: rgba(129, 140, 248, 0.45);
        }
        .erp-top-hamburger:active {
          transform: scale(0.96);
        }
        .erp-top-brand {
          display: inline-flex;
          align-items: center;
          font-size: 16.5px;
          font-weight: 700;
          letter-spacing: -0.025em;
          white-space: nowrap;
        }
        .erp-top-right {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-shrink: 0;
        }
        .erp-top-bell-wrap {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 3px;
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.1);
          transition: background 0.16s ease, border-color 0.16s ease;
        }
        .erp-top-bell-wrap:hover {
          background: rgba(255, 255, 255, 0.11);
          border-color: rgba(255, 255, 255, 0.2);
        }
        .erp-top-divider {
          width: 1px;
          height: 24px;
          background: rgba(255, 255, 255, 0.12);
          margin: 0 2px;
        }
        .erp-top-profile {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          padding: 4px 14px 4px 5px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.14);
          transition: background 0.18s ease, border-color 0.18s ease;
        }
        .erp-top-profile:hover {
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(129, 140, 248, 0.35);
        }
        .erp-top-avatar {
          width: 31px;
          height: 31px;
          border-radius: 50%;
          background: linear-gradient(135deg, #6366f1 0%, #a855f7 100%);
          color: #ffffff;
          font-size: 11.5px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          letter-spacing: -0.02em;
          box-shadow: 0 2px 6px rgba(99, 102, 241, 0.3);
          overflow: hidden;
          flex-shrink: 0;
        }
        .erp-top-avatar-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .erp-top-user-meta {
          text-align: left;
          line-height: 1.24;
        }
        .erp-top-user-name {
          font-size: 12.5px;
          font-weight: 600;
          color: inherit;
          white-space: nowrap;
        }
        .erp-top-user-email {
          font-size: 11px;
          opacity: 0.78;
          white-space: nowrap;
        }
        .erp-top-logout {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 14px;
          border-radius: 10px;
          border: 1px solid rgba(248, 113, 113, 0.28);
          background: rgba(239, 68, 68, 0.12);
          color: inherit;
          font-size: 12.5px;
          font-weight: 600;
          font-family: ${FONT};
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.18s ease, border-color 0.18s ease, transform 0.15s ease;
        }
        .erp-top-logout:hover {
          background: rgba(239, 68, 68, 0.24);
          border-color: rgba(248, 113, 113, 0.55);
        }
        .erp-top-logout:active {
          transform: scale(0.97);
        }

        @media (max-width: 767px) {
          .erp-top-navbar {
            padding: 0 12px;
            min-height: 56px;
            gap: 8px;
          }
          .erp-top-left {
            gap: 10px;
          }
          .erp-top-hamburger {
            width: 34px;
            height: 34px;
            border-radius: 8px;
          }
          .erp-top-brand {
            font-size: 15px;
          }
          .erp-top-right {
            gap: 6px;
          }
          .erp-top-bell-wrap {
            position: relative;
          }
          .erp-top-bell-wrap > div > div:last-child {
            position: fixed !important;
            top: 62px !important;
            left: 12px !important;
            right: 12px !important;
            width: auto !important;
            max-width: calc(100vw - 24px) !important;
            min-width: 0 !important;
            z-index: 1050 !important;
          }
          .erp-top-divider {
            display: none;
          }
          .erp-top-profile {
            padding: 2px;
            border-radius: 50%;
            background: transparent;
            border-color: transparent;
          }
          .erp-top-profile:hover {
            background: transparent;
            border-color: transparent;
          }
          .erp-top-user-meta {
            display: none;
          }
          .erp-top-logout {
            padding: 7px 10px;
            font-size: 12px;
            border-radius: 8px;
          }
        }
      `}</style>

      <nav className="erp-navbar erp-top-navbar">
        <div className="erp-top-left">
          <button
            type="button"
            className="erp-hamburger erp-top-hamburger"
            onClick={onToggleSidebar}
            aria-label="Toggle sidebar"
          >
            <Menu size={18} />
          </button>

          <div className="erp-navbar-brand erp-top-brand">
            <span>Employee ERP</span>
          </div>
        </div>

        <div className="erp-navbar-user erp-top-right">
          <div className="erp-top-bell-wrap">
            <NotificationBell />
          </div>

          <span className="erp-top-divider" aria-hidden="true" />

          <div
            className="erp-top-profile"
            title={`${displayTopName}${user?.email ? ` (${user.email})` : ""}`}
          >
            <span className="erp-top-avatar">
              {showImage ? (
                <img
                  src={avatarSrc}
                  alt={displayTopName}
                  className="erp-top-avatar-img"
                  onError={() => setImgError(true)}
                />
              ) : (
                initials
              )}
            </span>
            <div className="text-end erp-top-user-meta">
              <div className="erp-navbar-user-name erp-top-user-name">
                {displayTopName}
              </div>
              {user?.email && (
                <div className="erp-navbar-user-email erp-top-user-email">
                  {user.email}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            className="erp-btn-logout erp-top-logout"
            onClick={logout}
          >
            <LogOut size={14} />
            <span>Logout</span>
          </button>
        </div>
      </nav>
    </>
  );
};

export default Navbar;