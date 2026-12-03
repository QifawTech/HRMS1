import { useState, useEffect, useCallback } from "react";
import {
  Calendar as CalendarIcon,
  Search,
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  Activity,
  Building2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Save,
} from "lucide-react";
import Layout from "../../components/layout/Layout";
import Modal from "../../components/common/Modal";
import Toast from "../../components/common/Toast";
import * as api from "../../api/attendanceApi";
import * as deptApi from "../../api/departmentApi";

const FONT = "'Inter', 'Segoe UI', -apple-system, sans-serif";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const HOURS_12 = Array.from({ length: 12 }, (_, i) =>
  String(i + 1).padStart(2, "0")
);
const MINUTES_60 = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0")
);

const formatHours = (hours) => {
  if (hours === undefined || hours === null) return "—";
  const num = Number(hours);
  if (isNaN(num) || num <= 0) return "0h";
  const h = Math.floor(num);
  const m = Math.round((num - h) * 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
};

const formatMinutes = (mins) => {
  if (!mins || mins <= 0) return "0m";
  const num = Number(mins);
  if (isNaN(num) || num <= 0) return "0m";
  const h = Math.floor(num / 60);
  const m = Math.round(num % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
};

const formatTime = (iso) => {
  if (!iso) return "—";
  if (typeof iso === "string" && /^\d{1,2}:\d{2}\s*(AM|PM)$/i.test(iso.trim())) {
    return iso.trim();
  }
  try {
    const d = new Date(iso);
    if (!isNaN(d.getTime())) {
      return d.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    }
    const match = String(iso).match(/(\d{2}):(\d{2})/);
    if (match) {
      let [_, h, m] = match;
      h = parseInt(h, 10);
      const ampm = h >= 12 ? "PM" : "AM";
      h = h % 12 || 12;
      return `${h}:${m} ${ampm}`;
    }
    return "—";
  } catch {
    return "—";
  }
};

const formatShiftTime12 = (t) => {
  if (!t || typeof t !== "string") return "";
  const [hStr, mStr] = t.split(":");
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return t;
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
};

// Convert ISO datetime string to "HH:MM" (24h) internally
const toTimeInputValue = (iso) => {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (!isNaN(d.getTime())) {
      const hh = String(d.getHours()).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      return `${hh}:${mm}`;
    }
    const match = String(iso).match(/(\d{2}):(\d{2})/);
    if (match) return `${match[1]}:${match[2]}`;
    return "";
  } catch {
    return "";
  }
};

// Custom 12-Hour Time Picker (displays HH : MM AM/PM, stores/emits "HH:MM" 24h)
const Time12Input = ({ value, onChange }) => {
  const parse24 = (val) => {
    if (!val || !val.includes(":")) {
      return { hour: "", minute: "", period: "AM" };
    }
    const [hStr, mStr] = val.split(":");
    const h24 = parseInt(hStr, 10);
    const min = String(parseInt(mStr, 10) || 0).padStart(2, "0");
    if (Number.isNaN(h24)) return { hour: "", minute: "", period: "AM" };
    const period = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 || 12;
    return { hour: String(h12).padStart(2, "0"), minute: min, period };
  };

  const { hour, minute, period } = parse24(value);

  const emit = (nextHour, nextMin, nextPeriod) => {
    if (!nextHour) {
      onChange("");
      return;
    }
    let h = parseInt(nextHour, 10) % 12;
    if (nextPeriod === "PM") h += 12;
    const m = nextMin || "00";
    onChange(`${String(h).padStart(2, "0")}:${m}`);
  };

  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
      <select
        className="erp-input"
        style={{ padding: "8px 6px", fontSize: 13, fontWeight: 600 }}
        value={hour}
        onChange={(e) => emit(e.target.value, minute || "00", period)}
      >
        <option value="">HH</option>
        {HOURS_12.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>

      <span style={{ fontWeight: 700, color: "#64748b" }}>:</span>

      <select
        className="erp-input"
        style={{ padding: "8px 6px", fontSize: 13, fontWeight: 600 }}
        value={minute}
        disabled={!hour}
        onChange={(e) => emit(hour, e.target.value, period)}
      >
        <option value="">MM</option>
        {MINUTES_60.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>

      <select
        className="erp-input"
        style={{
          padding: "8px 6px",
          fontSize: 12.5,
          fontWeight: 700,
          color: "#4f46e5",
          minWidth: 66,
        }}
        value={period}
        disabled={!hour}
        onChange={(e) => emit(hour, minute || "00", e.target.value)}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
};

// Live preview calculation for HH:MM inputs (supports overnight/night shifts)
const previewWorkingHours = (in1, out1, in2 = "", out2 = "") => {
  const calcPair = (a, b) => {
    if (!a || !b) return 0;
    const [h1, m1] = a.split(":").map(Number);
    const [h2, m2] = b.split(":").map(Number);
    if ([h1, m1, h2, m2].some((v) => Number.isNaN(v))) return 0;
    let mins = h2 * 60 + m2 - (h1 * 60 + m1);
    if (mins < 0) mins += 24 * 60; // overnight shift
    return mins / 60;
  };
  return Number((calcPair(in1, out1) + calcPair(in2, out2)).toFixed(2));
};

const formatDateLong = (isoDate) => {
  if (!isoDate) return "—";
  try {
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return String(isoDate);
    return d.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(isoDate);
  }
};

const formatDateShort = (iso) => {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "2-digit",
      month: "short",
    });
  } catch {
    return String(iso);
  }
};

const StatCard = ({ label, value, icon: Icon, color, bg }) => (
  <div className="col-6 col-md-3">
    <div className="erp-card erp-stat-card">
      <div>
        <p className="erp-stat-label">{label}</p>
        <p className="erp-stat-value">{value}</p>
      </div>
      <div className="erp-stat-icon" style={{ backgroundColor: bg, color }}>
        <Icon size={20} />
      </div>
    </div>
  </div>
);

// ============================================
// Employee Monthly Report Modal
// ============================================
const EmployeeReportModal = ({ open, onClose, employee }) => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [data, setData] = useState({ records: [], summary: {} });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !employee) return;
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.getEmployeeMonthlyReport(
          employee.employee_id,
          year,
          month
        );
        setData(res.data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [open, employee, year, month]);

  const prevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear(year - 1);
    } else setMonth(month - 1);
  };

  const nextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear(year + 1);
    } else setMonth(month + 1);
  };

  const summary = data.summary || {};

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${employee?.employee_name} - Attendance Report`}
      footer={
        <button className="erp-btn erp-btn-outline" onClick={onClose}>
          Close
        </button>
      }
    >
      {employee && (
        <div style={{ fontFamily: FONT }}>
          <div
            style={{
              padding: 12,
              background: "#f9fafb",
              borderRadius: 8,
              marginBottom: 16,
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <div className="erp-avatar">
              {employee.employee_name
                ?.split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("")}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700 }}>{employee.employee_name}</div>
              <div style={{ fontSize: 12, color: "#6b7280" }}>
                {employee.employee_code}
                {employee.department_name && ` • ${employee.department_name}`}
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 16,
              padding: "8px 12px",
              background: "#eef2ff",
              borderRadius: 8,
            }}
          >
            <button
              className="erp-icon-btn"
              onClick={prevMonth}
              style={{ border: "none" }}
            >
              <ChevronLeft size={16} />
            </button>
            <div style={{ fontWeight: 700, fontSize: 14, color: "#4338ca" }}>
              {MONTHS[month - 1]} {year}
            </div>
            <button
              className="erp-icon-btn"
              onClick={nextMonth}
              style={{ border: "none" }}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="row g-2 mb-3">
            <div className="col-6 col-md">
              <div style={{ padding: 10, background: "#ecfdf5", borderRadius: 8, textAlign: "center" }}>
                <div style={{ fontSize: 10, color: "#6b7280", fontWeight: 600, textTransform: "uppercase" }}>Present</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: "#059669" }}>{summary.present_days || 0}</div>
              </div>
            </div>
            <div className="col-6 col-md">
              <div style={{ padding: 10, background: "#fef2f2", borderRadius: 8, textAlign: "center" }}>
                <div style={{ fontSize: 10, color: "#6b7280", fontWeight: 600, textTransform: "uppercase" }}>Absent</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: "#dc2626" }}>{summary.absent_days || 0}</div>
              </div>
            </div>
            <div className="col-6 col-md">
              <div style={{ padding: 10, background: "#fef3c7", borderRadius: 8, textAlign: "center" }}>
                <div style={{ fontSize: 10, color: "#6b7280", fontWeight: 600, textTransform: "uppercase" }}>Late</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: "#d97706" }}>{summary.late_days || 0}</div>
              </div>
            </div>
            <div className="col-6 col-md">
              <div style={{ padding: 10, background: "#fef2f2", borderRadius: 8, textAlign: "center" }}>
                <div style={{ fontSize: 10, color: "#6b7280", fontWeight: 600, textTransform: "uppercase" }}>Early</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: "#dc2626" }}>{summary.early_logout_days || 0}</div>
              </div>
            </div>
            <div className="col-6 col-md">
              <div style={{ padding: 10, background: "#eef2ff", borderRadius: 8, textAlign: "center" }}>
                <div style={{ fontSize: 10, color: "#6b7280", fontWeight: 600, textTransform: "uppercase" }}>Hours</div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "#4f46e5", marginTop: 3 }}>
                  {formatHours(summary.total_hours || 0)}
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              maxHeight: 350,
              overflowY: "auto",
              border: "1px solid var(--border)",
              borderRadius: 8,
            }}
          >
            {loading ? (
              <div className="text-center py-4" style={{ color: "#6b7280" }}>
                <div className="spinner-border spinner-border-sm me-2" />
                Loading...
              </div>
            ) : data.records.length === 0 ? (
              <div className="text-center py-4" style={{ color: "#6b7280" }}>
                <CalendarIcon size={32} style={{ display: "block", margin: "0 auto 8px", opacity: 0.4 }} />
                No records this month
              </div>
            ) : (
              <>
                <div className="d-none d-md-block">
                  <table className="erp-table" style={{ fontSize: 12.5 }}>
                    <thead style={{ position: "sticky", top: 0, zIndex: 1 }}>
                      <tr>
                        <th style={{ padding: "8px 10px" }}>Date</th>
                        <th style={{ padding: "8px 10px" }}>In</th>
                        <th style={{ padding: "8px 10px" }}>Out</th>
                        <th style={{ padding: "8px 10px" }}>Hours</th>
                        <th style={{ padding: "8px 10px" }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.records.map((r) => {
                        const isAccidentalWfh =
                          (r.work_mode || "").toUpperCase() === "ACCIDENTAL_WFH";

                        return (
                          <tr key={r._id}>
                            <td style={{ padding: "8px 10px", fontSize: 12 }}>
                              <div>{formatDateShort(r.date)}</div>
                              {isAccidentalWfh && (
                                <div
                                  style={{
                                    marginTop: 3,
                                    display: "inline-block",
                                    padding: "1px 6px",
                                    borderRadius: 5,
                                    background: "#e0f2fe",
                                    color: "#0369a1",
                                    fontSize: 9.5,
                                    fontWeight: 700,
                                  }}
                                >
                                  Accidental WFH
                                </div>
                              )}
                            </td>
                            <td style={{ padding: "8px 10px" }}>
                              <span
                                style={{
                                  color: r.is_late ? "#dc2626" : "#059669",
                                  fontWeight: 600,
                                  fontVariantNumeric: "tabular-nums",
                                }}
                              >
                                {formatTime(r.check_in)}
                              </span>
                              {r.is_late && (
                                <div style={{ fontSize: 10, color: "#dc2626" }}>
                                  Late {formatMinutes(r.late_minutes)}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: "8px 10px" }}>
                              <span
                                style={{
                                  color: r.is_early_logout ? "#dc2626" : "#d97706",
                                  fontWeight: 600,
                                  fontVariantNumeric: "tabular-nums",
                                }}
                              >
                                {formatTime(r.check_out)}
                              </span>
                              {r.is_early_logout && (
                                <div style={{ fontSize: 10, color: "#dc2626" }}>
                                  Early {formatMinutes(r.early_minutes)}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: "8px 10px", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                              {formatHours(r.working_hours)}
                            </td>
                            <td style={{ padding: "8px 10px" }}>
                              {r.is_late && r.is_early_logout ? (
                                <span className="erp-badge" style={{ background: "#fee2e2", color: "#991b1b", fontSize: 10 }}>
                                  Late+Early
                                </span>
                              ) : r.is_late ? (
                                <span className="erp-badge" style={{ background: "#fef3c7", color: "#92400e", fontSize: 10 }}>
                                  Late
                                </span>
                              ) : r.is_early_logout ? (
                                <span className="erp-badge" style={{ background: "#fef3c7", color: "#92400e", fontSize: 10 }}>
                                  Early
                                </span>
                              ) : (
                                <span className="erp-badge erp-badge-green" style={{ fontSize: 10 }}>
                                  Present
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="d-md-none" style={{ padding: 10 }}>
                  {data.records.map((r) => {
                    const isAccidentalWfh =
                      (r.work_mode || "").toUpperCase() === "ACCIDENTAL_WFH";

                    return (
                      <div
                        key={r._id}
                        style={{
                          padding: 12,
                          border: "1px solid #e2e8f0",
                          borderRadius: 10,
                          marginBottom: 10,
                          background: "white",
                          fontFamily: FONT,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10, gap: 8 }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 13, color: "#0f172a" }}>
                              {formatDateShort(r.date)}
                            </div>
                            {isAccidentalWfh && (
                              <div style={{ marginTop: 4, display: "inline-block", padding: "2px 7px", borderRadius: 5, background: "#e0f2fe", color: "#0369a1", fontSize: 10, fontWeight: 700 }}>
                                Accidental Work From Home
                              </div>
                            )}
                          </div>
                          {r.is_late && r.is_early_logout ? (
                            <span className="erp-badge" style={{ background: "#fee2e2", color: "#991b1b", fontSize: 10 }}>Late+Early</span>
                          ) : r.is_late ? (
                            <span className="erp-badge" style={{ background: "#fef3c7", color: "#92400e", fontSize: 10 }}>Late</span>
                          ) : r.is_early_logout ? (
                            <span className="erp-badge" style={{ background: "#fef3c7", color: "#92400e", fontSize: 10 }}>Early</span>
                          ) : (
                            <span className="erp-badge erp-badge-green" style={{ fontSize: 10 }}>Present</span>
                          )}
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 12px", fontSize: 12.5 }}>
                          <div>
                            <div style={{ fontSize: 10, color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.3 }}>Check In</div>
                            <div style={{ fontWeight: 600, marginTop: 2, color: r.is_late ? "#dc2626" : "#059669", fontVariantNumeric: "tabular-nums" }}>
                              {formatTime(r.check_in)}
                            </div>
                          </div>
                          <div>
                            <div style={{ fontSize: 10, color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.3 }}>Check Out</div>
                            <div style={{ fontWeight: 600, marginTop: 2, color: r.is_early_logout ? "#dc2626" : "#d97706", fontVariantNumeric: "tabular-nums" }}>
                              {formatTime(r.check_out)}
                            </div>
                          </div>
                          <div>
                            <div style={{ fontSize: 10, color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.3 }}>Hours</div>
                            <div style={{ fontWeight: 700, marginTop: 2, color: "#4f46e5", fontVariantNumeric: "tabular-nums" }}>
                              {formatHours(r.working_hours)}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};

// ============================================
// Main Attendance Page
// ============================================
const Attendance = () => {
  const [data, setData] = useState({ records: [], summary: {} });
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const getTodayDateStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const [selectedDate, setSelectedDate] = useState(getTodayDateStr);
  const [filterDept, setFilterDept] = useState("");
  const [filterWorkMode, setFilterWorkMode] = useState("ALL");
  const [search, setSearch] = useState("");
  const [reportEmployee, setReportEmployee] = useState(null);

  // Manual Edit Time Modal State
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    check_in: "",
    check_out: "",
    check_in_2: "",
    check_out_2: "",
    notes: "",
  });
  const [editSaving, setEditSaving] = useState(false);

  useEffect(() => {
    deptApi
      .listDepartments()
      .then((res) => setDepartments(res.data))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAllAttendance(selectedDate, filterDept, search);
      setData(res.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, filterDept, search]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const openEditModal = (e, record) => {
    e.stopPropagation();
    setEditTarget(record);
    setEditForm({
      check_in: toTimeInputValue(record.check_in),
      check_out: toTimeInputValue(record.check_out),
      check_in_2: toTimeInputValue(record.check_in_2),
      check_out_2: toTimeInputValue(record.check_out_2),
      notes: "",
    });
  };

  const handleSaveManualEdit = async () => {
    if (!editTarget) return;
    if (!editForm.check_in && !editForm.check_out) {
      setToast({
        message: "Please enter at least Check-In or Check-Out time",
        type: "error",
      });
      return;
    }

    setEditSaving(true);
    try {
      const payload = {
        date: editTarget.date || selectedDate,
        check_in: editForm.check_in || null,
        check_out: editForm.check_out || null,
        notes: editForm.notes.trim(),
      };
      if (editForm.check_in_2 || editForm.check_out_2 || editTarget.check_in_2 || editTarget.check_out_2) {
        payload.check_in_2 = editForm.check_in_2 || null;
        payload.check_out_2 = editForm.check_out_2 || null;
      }

      const res = await api.manualEditAttendance(editTarget.employee_id, payload);
      const updatedHours = res?.data?.record?.working_hours;
      setToast({
        message: `Attendance updated! Working hours: ${formatHours(updatedHours)}`,
        type: "success",
      });
      setEditTarget(null);
      load();
    } catch (err) {
      setToast({
        message: err?.response?.data?.error || "Failed to update attendance",
        type: "error",
      });
    } finally {
      setEditSaving(false);
    }
  };

  const summary = data.summary || {};
  const filteredRecords =
    filterWorkMode === "ACCIDENTAL_WFH"
      ? (data.records || []).filter(
          (r) => (r.work_mode || "").toUpperCase() === "ACCIDENTAL_WFH"
        )
      : data.records || [];

  const livePreviewHrs = previewWorkingHours(
    editForm.check_in,
    editForm.check_out,
    editForm.check_in_2,
    editForm.check_out_2
  );

  return (
    <Layout>
      <style>{`
        .att-page * { font-family: ${FONT}; }
        .att-page { font-family: ${FONT}; }

        .att-mobile-card {
          padding: 14px;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          background: #fff;
          margin-bottom: 10px;
          font-family: ${FONT};
          cursor: pointer;
          transition: box-shadow 0.15s, transform 0.15s;
        }
        .att-mobile-card:active {
          transform: scale(0.99);
          box-shadow: 0 2px 10px rgba(0,0,0,0.05);
        }
        .att-mobile-head {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 12px;
        }
        .att-mobile-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px 12px;
          font-size: 12.5px;
        }
        .att-mobile-field-label {
          font-size: 10px;
          color: #94a3b8;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.3px;
        }
        .att-mobile-field-value {
          font-weight: 600;
          margin-top: 2px;
          font-variant-numeric: tabular-nums;
        }

        @media (max-width: 767px) {
          .att-page .erp-page-title { font-size: 22px; }
          .att-page .erp-page-subtitle { font-size: 12.5px; }
          .att-page .erp-stat-value { font-size: 20px; }
          .att-page .erp-stat-label { font-size: 10.5px; }
        }
      `}</style>

      <div className="att-page">
        <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
          <div>
            <h1 className="erp-page-title">Attendance</h1>
            <p className="erp-page-subtitle mb-0">
              View and manage employee attendance •{" "}
              <span style={{ color: "#4f46e5", fontWeight: 600 }}>
                Tap any employee for full report
              </span>
            </p>
          </div>
        </div>

        <div className="erp-card mb-3" style={{ padding: 12 }}>
          <div className="row g-2 align-items-end">
            <div className="col-12 col-md-3">
              <label className="erp-label">Date</label>
              <input
                type="date"
                className="erp-input"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                max={new Date().toISOString().split("T")[0]}
              />
            </div>
            <div className="col-12 col-md-3">
              <label className="erp-label">Department</label>
              <select
                className="erp-input"
                value={filterDept}
                onChange={(e) => setFilterDept(e.target.value)}
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-12 col-md-3">
              <label className="erp-label">Work Mode Filter</label>
              <select
                className="erp-input"
                value={filterWorkMode}
                onChange={(e) => setFilterWorkMode(e.target.value)}
              >
                <option value="ALL">All Employees</option>
                <option value="ACCIDENTAL_WFH">Accidental WFH Only</option>
              </select>
            </div>
            <div className="col-12 col-md-3">
              <label className="erp-label">Search Employee</label>
              <div className="erp-input-wrapper">
                <Search size={16} className="erp-input-icon" />
                <input
                  className="erp-input"
                  placeholder="Name or employee code..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 8,
            marginBottom: 12,
            paddingLeft: 4,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <CalendarIcon size={16} color="#4f46e5" />
            <span style={{ fontSize: 13.5, fontWeight: 600 }}>
              {formatDateLong(selectedDate)}
            </span>
          </div>
          {filterWorkMode === "ACCIDENTAL_WFH" && (
            <span
              className="erp-badge"
              style={{
                background: "#e0f2fe",
                color: "#0369a1",
                fontWeight: 700,
              }}
            >
              Accidental WFH: {filteredRecords.length}
            </span>
          )}
        </div>

        <div className="row g-3 mb-3">
          <StatCard
            label="Present"
            value={summary.present || 0}
            icon={CheckCircle2}
            color="#059669"
            bg="#ecfdf5"
          />
          <StatCard
            label="Working"
            value={summary.working || 0}
            icon={Activity}
            color="#4f46e5"
            bg="#eef2ff"
          />
          <StatCard
            label="Absent"
            value={summary.absent || 0}
            icon={XCircle}
            color="#dc2626"
            bg="#fef2f2"
          />
          <StatCard
            label="Total Hours"
            value={formatHours(summary.total_hours)}
            icon={Clock}
            color="#0891b2"
            bg="#ecfeff"
          />
        </div>

        {loading ? (
          <div className="erp-card text-center py-5" style={{ color: "#6b7280" }}>
            <div className="spinner-border spinner-border-sm me-2" />
            Loading attendance...
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="erp-card text-center py-5">
            <Users size={42} color="#d1d5db" style={{ marginBottom: 12 }} />
            <h5 style={{ fontWeight: 600 }}>No records found</h5>
            <p style={{ color: "#6b7280", margin: 0 }}>
              {filterWorkMode === "ACCIDENTAL_WFH"
                ? "No Accidental WFH records for this date"
                : "No attendance data for this date"}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop View — Table */}
            <div
              className="erp-card d-none d-lg-block"
              style={{ padding: 0, overflow: "hidden" }}
            >
              <div className="table-responsive">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>Check In</th>
                      <th>Check Out</th>
                      <th>Working Hours</th>
                      <th>Status</th>
                      <th style={{ width: 90 }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.map((r) => {
                      const isAccidentalWfh =
                        (r.work_mode || "").toUpperCase() === "ACCIDENTAL_WFH";

                      return (
                        <tr
                          key={r.employee_id}
                          onClick={() => setReportEmployee(r)}
                          style={{
                            cursor: "pointer",
                            opacity: r.status === "ABSENT" ? 0.65 : 1,
                          }}
                          title="Click for full report"
                        >
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <div
                                className="erp-avatar"
                                style={
                                  r.status === "ABSENT"
                                    ? { background: "#9ca3af" }
                                    : {}
                                }
                              >
                                {r.employee_name
                                  ?.split(" ")
                                  .map((n) => n[0])
                                  .slice(0, 2)
                                  .join("")}
                              </div>
                              <div>
                                <div style={{ fontWeight: 600 }}>
                                  {r.employee_name}
                                </div>
                                <div style={{ fontSize: 12, color: "#6b7280" }}>
                                  {r.employee_code}
                                </div>
                                {isAccidentalWfh && (
                                  <div
                                    style={{
                                      marginTop: 4,
                                      display: "inline-block",
                                      padding: "2px 8px",
                                      borderRadius: 6,
                                      background: "#e0f2fe",
                                      color: "#0369a1",
                                      fontSize: 10.5,
                                      fontWeight: 700,
                                    }}
                                  >
                                    Accidental Work From Home
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            {r.department_name ? (
                              <span className="erp-badge erp-badge-blue">
                                <Building2 size={11} />
                                {r.department_name}
                              </span>
                            ) : (
                              <span style={{ color: "#9ca3af" }}>—</span>
                            )}
                          </td>
                          <td>
                            <div
                              style={{
                                fontVariantNumeric: "tabular-nums",
                                fontWeight: 600,
                                color: r.check_in
                                  ? r.is_late
                                    ? "#dc2626"
                                    : "#059669"
                                  : "#9ca3af",
                              }}
                            >
                              {formatTime(r.check_in)}
                            </div>
                            {r.check_in && r.is_late && (
                              <div
                                style={{
                                  fontSize: 10.5,
                                  color: "#dc2626",
                                  fontWeight: 600,
                                }}
                              >
                                ⚠️ Late {formatMinutes(r.late_minutes)}
                              </div>
                            )}
                          </td>
                          <td>
                            <div
                              style={{
                                fontVariantNumeric: "tabular-nums",
                                fontWeight: 600,
                                color: r.check_out
                                  ? r.is_early_logout
                                    ? "#dc2626"
                                    : "#d97706"
                                  : "#9ca3af",
                              }}
                            >
                              {formatTime(r.check_out)}
                            </div>
                            {r.check_out && r.is_early_logout && (
                              <div
                                style={{
                                  fontSize: 10.5,
                                  color: "#dc2626",
                                  fontWeight: 600,
                                }}
                              >
                                ⚠️ Early {formatMinutes(r.early_minutes)}
                              </div>
                            )}
                          </td>
                          <td
                            style={{
                              fontVariantNumeric: "tabular-nums",
                              fontWeight: 600,
                            }}
                          >
                            {formatHours(r.working_hours)}
                          </td>
                          <td>
                            {r.status === "PRESENT" && (
                              <span className="erp-badge erp-badge-green">● Present</span>
                            )}
                            {r.status === "WORKING" && (
                              <span className="erp-badge erp-badge-blue">● Working</span>
                            )}
                            {r.status === "ABSENT" && (
                              <span className="erp-badge erp-badge-gray">● Absent</span>
                            )}
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="erp-icon-btn"
                              onClick={(e) => openEditModal(e, r)}
                              title="Edit Check-In / Check-Out Time"
                              style={{
                                color: "#4f46e5",
                                background: "#eef2ff",
                                borderColor: "#c7d2fe",
                              }}
                            >
                              <Edit2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile + Tablet — Cards */}
            <div className="d-lg-none">
              {filteredRecords.map((r) => {
                const isAccidentalWfh =
                  (r.work_mode || "").toUpperCase() === "ACCIDENTAL_WFH";

                return (
                  <div
                    key={r.employee_id}
                    className="att-mobile-card"
                    onClick={() => setReportEmployee(r)}
                    style={{
                      opacity: r.status === "ABSENT" ? 0.7 : 1,
                    }}
                  >
                    <div className="att-mobile-head">
                      <div
                        className="erp-avatar"
                        style={{
                          flexShrink: 0,
                          ...(r.status === "ABSENT"
                            ? { background: "#9ca3af" }
                            : {}),
                        }}
                      >
                        {r.employee_name
                          ?.split(" ")
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join("")}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: 14.5,
                            marginBottom: 2,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {r.employee_name}
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: "#6b7280",
                            display: "flex",
                            gap: 6,
                            alignItems: "center",
                            flexWrap: "wrap",
                          }}
                        >
                          <span>{r.employee_code}</span>
                          {r.department_name && (
                            <>
                              <span style={{ color: "#cbd5e1" }}>•</span>
                              <span>{r.department_name}</span>
                            </>
                          )}
                        </div>
                        {isAccidentalWfh && (
                          <div
                            style={{
                              marginTop: 5,
                              display: "inline-block",
                              padding: "2px 8px",
                              borderRadius: 6,
                              background: "#e0f2fe",
                              color: "#0369a1",
                              fontSize: 10.5,
                              fontWeight: 700,
                            }}
                          >
                            Accidental Work From Home
                          </div>
                        )}
                      </div>
                      <div style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 6 }}>
                        {r.status === "PRESENT" && (
                          <span className="erp-badge erp-badge-green">● Present</span>
                        )}
                        {r.status === "WORKING" && (
                          <span className="erp-badge erp-badge-blue">● Working</span>
                        )}
                        {r.status === "ABSENT" && (
                          <span className="erp-badge erp-badge-gray">● Absent</span>
                        )}
                      </div>
                    </div>

                    <div className="att-mobile-grid">
                      <div>
                        <div className="att-mobile-field-label">Check In</div>
                        <div
                          className="att-mobile-field-value"
                          style={{
                            color: r.check_in
                              ? r.is_late
                                ? "#dc2626"
                                : "#059669"
                              : "#9ca3af",
                          }}
                        >
                          {formatTime(r.check_in)}
                        </div>
                        {r.check_in && r.is_late && (
                          <div
                            style={{
                              fontSize: 10,
                              color: "#dc2626",
                              fontWeight: 600,
                              marginTop: 1,
                            }}
                          >
                            ⚠️ Late {formatMinutes(r.late_minutes)}
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="att-mobile-field-label">Check Out</div>
                        <div
                          className="att-mobile-field-value"
                          style={{
                            color: r.check_out
                              ? r.is_early_logout
                                ? "#dc2626"
                                : "#d97706"
                              : "#9ca3af",
                          }}
                        >
                          {formatTime(r.check_out)}
                        </div>
                        {r.check_out && r.is_early_logout && (
                          <div
                            style={{
                              fontSize: 10,
                              color: "#dc2626",
                              fontWeight: 600,
                              marginTop: 1,
                            }}
                          >
                            ⚠️ Early {formatMinutes(r.early_minutes)}
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="att-mobile-field-label">
                          Working Hours
                        </div>
                        <div
                          className="att-mobile-field-value"
                          style={{ color: "#4f46e5" }}
                        >
                          {formatHours(r.working_hours)}
                        </div>
                      </div>
                      <div>
                        <div className="att-mobile-field-label">
                          Department
                        </div>
                        <div className="att-mobile-field-value">
                          {r.department_name || "—"}
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        marginTop: 10,
                        paddingTop: 10,
                        borderTop: "1px dashed #e2e8f0",
                        display: "flex",
                        justifyContent: "flex-end",
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="erp-btn erp-btn-outline"
                        onClick={(e) => openEditModal(e, r)}
                        style={{
                          fontSize: 12,
                          padding: "5px 12px",
                          color: "#4f46e5",
                          borderColor: "#c7d2fe",
                          background: "#eef2ff",
                        }}
                      >
                        <Edit2 size={13} /> Edit Time
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Employee Report Modal */}
        <EmployeeReportModal
          open={!!reportEmployee}
          onClose={() => setReportEmployee(null)}
          employee={reportEmployee}
        />

        {/* Manual Edit Time Modal */}
        <Modal
          open={!!editTarget}
          onClose={() => setEditTarget(null)}
          title="Edit Attendance Time"
          footer={
            <>
              <button
                type="button"
                className="erp-btn erp-btn-outline"
                onClick={() => setEditTarget(null)}
                style={{ fontFamily: FONT }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="erp-btn erp-btn-primary"
                onClick={handleSaveManualEdit}
                disabled={editSaving}
                style={{ fontFamily: FONT }}
              >
                <Save size={14} />
                {editSaving ? "Saving..." : "Save & Recalculate"}
              </button>
            </>
          }
        >
          {editTarget && (
            <div style={{ fontFamily: FONT }}>
              <div
                style={{
                  padding: 12,
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: 8,
                  marginBottom: 16,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14, color: "#0f172a" }}>
                  {editTarget.employee_name}
                </div>
                <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                  {editTarget.employee_code} • {formatDateLong(editTarget.date || selectedDate)}
                </div>

                {/* Employee Shift Timing */}
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: "1px dashed #e2e8f0",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 12,
                    color: "#4338ca",
                    fontWeight: 600,
                  }}
                >
                  <Clock size={13} />
                  <span>
                    Shift: {editTarget.shift_name || "Default Shift"}
                    {editTarget.shift_start && editTarget.shift_end
                      ? ` (${formatShiftTime12(editTarget.shift_start)} - ${formatShiftTime12(editTarget.shift_end)})`
                      : ""}
                  </span>
                </div>
              </div>

              <div className="row g-3 mb-3">
                <div className="col-12 col-sm-6">
                  <label className="erp-label">Check-In Time (12h)</label>
                  <Time12Input
                    value={editForm.check_in}
                    onChange={(val) =>
                      setEditForm((prev) => ({ ...prev, check_in: val }))
                    }
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label className="erp-label">Check-Out Time (12h)</label>
                  <Time12Input
                    value={editForm.check_out}
                    onChange={(val) =>
                      setEditForm((prev) => ({ ...prev, check_out: val }))
                    }
                  />
                </div>
              </div>

              {(editTarget.check_in_2 || editTarget.check_out_2) && (
                <div className="row g-3 mb-3">
                  <div className="col-12 col-sm-6">
                    <label className="erp-label">Shift 2 Check-In (12h)</label>
                    <Time12Input
                      value={editForm.check_in_2}
                      onChange={(val) =>
                        setEditForm((prev) => ({ ...prev, check_in_2: val }))
                      }
                    />
                  </div>
                  <div className="col-12 col-sm-6">
                    <label className="erp-label">Shift 2 Check-Out (12h)</label>
                    <Time12Input
                      value={editForm.check_out_2}
                      onChange={(val) =>
                        setEditForm((prev) => ({ ...prev, check_out_2: val }))
                      }
                    />
                  </div>
                </div>
              )}

              <div
                style={{
                  padding: "10px 14px",
                  borderRadius: 8,
                  background: "#eef2ff",
                  border: "1px solid #c7d2fe",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 14,
                }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 600, color: "#3730a3" }}>
                  Recalculated Working Hours
                </span>
                <span style={{ fontSize: 15, fontWeight: 800, color: "#4f46e5" }}>
                  {formatHours(livePreviewHrs)}
                </span>
              </div>

              <div className="mb-2">
                <label className="erp-label">Correction Note (Optional)</label>
                <textarea
                  className="erp-input"
                  rows={2}
                  placeholder="e.g., Employee forgot to punch out, corrected per shift end time"
                  value={editForm.notes}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  style={{ resize: "vertical" }}
                />
              </div>
            </div>
          )}
        </Modal>

        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
          />
        )}
      </div>
    </Layout>
  );
};

export default Attendance;