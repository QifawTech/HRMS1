import { getFullFileUrl } from '../../utils/apiUrl';
import { useState, useEffect, useCallback, useRef } from "react";
import {
  UserPlus,
  Search,
  Edit2,
  UserCheck,
  Mail,
  Phone,
  Building2,
  Briefcase,
  Hash,
  AlertTriangle,
  Eye,
  Clock,
  Calendar,
  Save,
  Trash2,
  CheckCircle2,
  GraduationCap,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Power,
  PowerOff,
} from "lucide-react";
import Layout from "../../components/layout/Layout";
import Modal from "../../components/common/Modal";
import Toast from "../../components/common/Toast";
import EmployeeDetailsModal from "../../components/employees/EmployeeDetailsModal";
import * as api from "../../api/employeeApi";
import * as deptApi from "../../api/departmentApi";
import * as desigApi from "../../api/designationApi";
import * as settingsApi from "../../api/settingsApi";
import * as shiftApi from "../../api/shiftApi";
import * as resignApi from "../../api/resignationApi";
import * as insApi from "../../api/insuranceApi";
import { formatDateTime } from "../../utils/dateUtils";

const FONT = "'Inter', 'Segoe UI', -apple-system, sans-serif";

const getProfilePicUrl = (url) => getFullFileUrl(url);

// 24-hour ? 12-hour (AM/PM)
const formatTime12 = (t) => {
  if (!t) return "—";
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
};

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEK_DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const CURRENT_YEAR = new Date().getFullYear();
const DOB_YEARS = Array.from({ length: 80 }, (_, idx) => CURRENT_YEAR - idx);

const formatDobDisplay = (isoDate) => {
  if (!isoDate) return "";
  const parts = String(isoDate).split("-");
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const mIdx = parseInt(m, 10) - 1;
  if (mIdx < 0 || mIdx > 11) return isoDate;
  return `${d.padStart(2, "0")} ${MONTH_NAMES[mIdx].slice(0, 3)} ${y}`;
};

const DobCalendarInput = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const parsed = (() => {
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m, d] = value.split("-").map(Number);
      return { year: y, month: m - 1, day: d };
    }
    return { year: 1998, month: 0, day: null };
  })();

  const [viewYear, setViewYear] = useState(parsed.year);
  const [viewMonth, setViewMonth] = useState(parsed.month);

  useEffect(() => {
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m] = value.split("-").map(Number);
      setViewYear(y);
      setViewMonth(m - 1);
    }
  }, [value]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(d);
  }

  const selectDay = (dayNum) => {
    const mm = String(viewMonth + 1).padStart(2, "0");
    const dd = String(dayNum).padStart(2, "0");
    onChange(`${viewYear}-${mm}-${dd}`);
    setOpen(false);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div ref={containerRef} style={{ position: "relative", fontFamily: FONT }}>
      <div
        onClick={() => setOpen((o) => !o)}
        className="erp-input"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          cursor: "pointer",
          background: "#ffffff",
          userSelect: "none",
          minHeight: 38,
        }}
      >
        <span
          style={{
            fontSize: 13,
            color: value ? "#0f172a" : "#94a3b8",
            fontWeight: value ? 600 : 400,
          }}
        >
          {value ? formatDobDisplay(value) : "Select Date of Birth"}
        </span>
        <Calendar size={15} color="#64748b" style={{ flexShrink: 0 }} />
      </div>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            width: 276,
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: 12,
            boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.14)",
            padding: 12,
            zIndex: 1080,
          }}
        >
          {/* Month & Year Controls */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 6,
              marginBottom: 10,
            }}
          >
            <button
              type="button"
              onClick={prevMonth}
              style={{
                width: 28,
                height: 28,
                borderRadius: 7,
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                color: "#334155",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <ChevronLeft size={14} />
            </button>

            <div style={{ display: "flex", gap: 4, flex: 1 }}>
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                style={{
                  flex: 1,
                  padding: "4px 6px",
                  borderRadius: 7,
                  border: "1px solid #e2e8f0",
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#0f172a",
                  background: "#ffffff",
                  fontFamily: FONT,
                }}
              >
                {MONTH_NAMES.map((mName, idx) => (
                  <option key={mName} value={idx}>
                    {mName.slice(0, 3)}
                  </option>
                ))}
              </select>

              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                style={{
                  padding: "4px 6px",
                  borderRadius: 7,
                  border: "1px solid #e2e8f0",
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#0f172a",
                  background: "#ffffff",
                  fontFamily: FONT,
                }}
              >
                {DOB_YEARS.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={nextMonth}
              style={{
                width: 28,
                height: 28,
                borderRadius: 7,
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                color: "#334155",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Weekday Headers */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              gap: 2,
              textAlign: "center",
              marginBottom: 4,
            }}
          >
            {WEEK_DAYS.map((wd) => (
              <div
                key={wd}
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: "#94a3b8",
                  padding: "2px 0",
                }}
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              gap: 2,
              textAlign: "center",
            }}
          >
            {cells.map((dayNum, idx) => {
              if (!dayNum) {
                return <div key={`empty-${idx}`} style={{ height: 30 }} />;
              }
              const isSelected =
                parsed.day === dayNum &&
                parsed.month === viewMonth &&
                parsed.year === viewYear;

              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() => selectDay(dayNum)}
                  style={{
                    height: 30,
                    borderRadius: 7,
                    border: "none",
                    background: isSelected ? "#4f46e5" : "transparent",
                    color: isSelected ? "#ffffff" : "#0f172a",
                    fontSize: 12,
                    fontWeight: isSelected ? 700 : 500,
                    cursor: "pointer",
                    fontFamily: FONT,
                  }}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          {/* Bottom Bar */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginTop: 8,
              paddingTop: 8,
              borderTop: "1px solid #f1f5f9",
            }}
          >
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              style={{
                border: "none",
                background: "transparent",
                color: "#64748b",
                fontSize: 11.5,
                fontWeight: 600,
                cursor: "pointer",
                padding: "2px 6px",
                fontFamily: FONT,
              }}
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{
                border: "none",
                background: "#eef2ff",
                color: "#4f46e5",
                fontSize: 11.5,
                fontWeight: 700,
                cursor: "pointer",
                padding: "3px 10px",
                borderRadius: 6,
                fontFamily: FONT,
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const MiniBox = ({ label, value, highlight }) => (
  <div
    style={{
      padding: "8px 10px",
      background: "white",
      borderRadius: 8,
      border: "1px solid #e2e8f0",
      textAlign: "center",
      fontFamily: FONT,
    }}
  >
    <div
      style={{
        fontSize: 9.5,
        fontWeight: 700,
        color: "#94a3b8",
        textTransform: "uppercase",
        letterSpacing: 0.4,
        marginBottom: 3,
      }}
    >
      {label}
    </div>
    <div
      style={{
        fontSize: 13,
        fontWeight: 800,
        color: highlight ? "#4f46e5" : "#0f172a",
        letterSpacing: "-0.2px",
      }}
    >
      {value}
    </div>
  </div>
);

const emptyForm = {
  first_name: "",
  last_name: "",
  email: "",
  password: "",
  employee_code: "",
  phone: "",
  address: "",
  department_id: "",
  designation_id: "",
  shift_id: "",
  insurance_id: "",
  date_of_joining: new Date().toISOString().split("T")[0],
  end_date: "",
  total_salary: "",
  employment_type: "PERMANENT",
  work_mode: "OFFICE",
  intern_category: "",
  intern_end_date: "",

  // ? NEW FIELDS
  dob: "",
  gender: "",
  blood_group: "",
  bank_account_no: "",
  bank_name: "",
  ifsc_code: "",
  emergency_name: "",
  emergency_phone: "",
  emergency_relation: "",
};

const Employees = () => {
  const [items, setItems] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [insurances, setInsurances] = useState([]);
  const [payrollSettings, setPayrollSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterDept, setFilterDept] = useState("");
  const [filterStatus, setFilterStatus] = useState("ACTIVE");
  const [filterType, setFilterType] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [togglingId, setTogglingId] = useState(null);

  // ? NEW: Deduction Toggles
  const [deductionToggles, setDeductionToggles] = useState({
    pf: true,
    esi: true,
    pt: true,
    tds: true,
  });

  const [terminateReason, setTerminateReason] = useState("");

  const [ptPreview, setPtPreview] = useState(null);
  const [ptLoading, setPtLoading] = useState(false);

  const [detailsTarget, setDetailsTarget] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [editLastDayTarget, setEditLastDayTarget] = useState(null);
  const [editLastDay, setEditLastDay] = useState("");
  const [editLastDayReason, setEditLastDayReason] = useState("");
  const [editLastDaySaving, setEditLastDaySaving] = useState(false);

  const [confirmModal, setConfirmModal] = useState(false);
  const [confirmEmp, setConfirmEmp] = useState(null);
  const [confirmForm, setConfirmForm] = useState({
    employment_type: "PERMANENT",
    confirmation_date: new Date().toISOString().slice(0, 10),
    new_salary: "",
    new_designation_id: "",
    notes: "",
  });
  const [confirmSaving, setConfirmSaving] = useState(false);

  useEffect(() => {
    deptApi
      .listDepartments()
      .then((res) => setDepartments(Array.isArray(res.data) ? res.data : []))
      .catch(() => {});
    desigApi
      .listDesignations()
      .then((res) => setDesignations(Array.isArray(res.data) ? res.data : []))
      .catch(() => {});
    settingsApi
      .getCompanySettings()
      .then((res) => setPayrollSettings(res.data))
      .catch(() => {});
    shiftApi
      .listShifts()
      .then((res) => setShifts(Array.isArray(res.data) ? res.data : []))
      .catch(() => {});
    insApi
      .listInsurances()
      .then((res) => setInsurances(Array.isArray(res.data) ? res.data : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const salary = parseFloat(form.total_salary) || 0;
    if (salary <= 0 || !modalOpen) {
      setPtPreview(null);
      return;
    }
    const timer = setTimeout(async () => {
      setPtLoading(true);
      try {
        const res = await api.calculateProfessionalTax(salary);
        setPtPreview(res.data);
      } catch (err) {
        setPtPreview(null);
      } finally {
        setPtLoading(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [form.total_salary, modalOpen]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listEmployees(
        search,
        filterDept,
        filterStatus,
        filterType,
        1,
        500
      );

      if (
        res.data &&
        typeof res.data === "object" &&
        Array.isArray(res.data.data)
      ) {
        setItems(res.data.data);
      } else {
        setItems(Array.isArray(res.data) ? res.data : []);
      }
    } catch (e) {
      setToast({ message: "Failed to load employees", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [search, filterDept, filterStatus, filterType]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const fetchNextCodeForType = useCallback(async (empType) => {
    const normalized = (empType || "PERMANENT").toUpperCase();
    try {
      const res = await api.getNextCode(normalized);
      if (res?.data?.employee_code) {
        setForm((f) => ({ ...f, employee_code: res.data.employee_code }));
      }
    } catch {}
  }, []);

  const openAdd = async () => {
    setEditing(null);
    setForm(emptyForm);
    setPtPreview(null);
    setTerminateReason("");
    setDeductionToggles({ pf: true, esi: true, pt: true, tds: true });
    setModalOpen(true);
    await fetchNextCodeForType(emptyForm.employment_type);
  };

  const openEdit = (item) => {
    setEditing(item);
    const s = item.salary || {};
    const total =
      s.total ||
      (s.basic || 0) + (s.hra || 0) + (s.special_allowance || 0) ||
      "";
    setForm({
      first_name: item.first_name || "",
      last_name: item.last_name || "",
      email: item.email || "",
      password: "",
      employee_code: item.employee_code || "",
      phone: item.phone || "",
      address: item.address || "",
      department_id: item.department_id || "",
      designation_id: item.designation_id || "",
      shift_id: item.shift_id || "",
      insurance_id: item.insurance_id || "",
      date_of_joining: item.date_of_joining
        ? item.date_of_joining.split("T")[0]
        : "",
      end_date: item.end_date ? item.end_date.split("T")[0] : "",
      total_salary: total || "",
      employment_type: item.employment_type || "PERMANENT",
      work_mode: item.work_mode || "OFFICE",
      intern_category: item.intern_category || "",
      intern_end_date: item.intern_end_date
        ? item.intern_end_date.split("T")[0]
        : "",

      // Load NEW fields in Edit
      dob: item.dob ? String(item.dob).split("T")[0] : "",
      gender: item.gender || "",
      blood_group: item.blood_group || "",
      bank_account_no: item.bank_account_no || "",
      bank_name: item.bank_name || "",
      ifsc_code: item.ifsc_code || "",
      emergency_name: item.emergency_name || "",
      emergency_phone: item.emergency_phone || "",
      emergency_relation: item.emergency_relation || "",
    });

    setDeductionToggles({
      pf: s.pf_applicable !== false,
      esi: s.esi_applicable !== false,
      pt: s.pt_applicable !== false,
      tds: s.tds_applicable !== false,
    });

    setTerminateReason("");
    if (s.professional_tax !== undefined || s.six_month_gross !== undefined) {
      setPtPreview({
        six_month_gross: s.six_month_gross,
        professional_tax: s.professional_tax,
      });
    } else {
      setPtPreview(null);
    }
    setModalOpen(true);
  };

  const selectedInsurance = insurances.find(
    (ins) => ins._id === form.insurance_id
  );
  const monthlyInsurance = selectedInsurance
    ? Number(selectedInsurance.annual_amount || 0) / 12
    : 0;

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!form.first_name.trim() || !form.last_name.trim()) return;

    if (!editing) {
      if (!form.email.trim() || !form.password.trim()) {
        setToast({ message: "Email and password required", type: "error" });
        return;
      }
      if (form.password.length < 6) {
        setToast({
          message: "Password must be at least 6 characters",
          type: "error",
        });
        return;
      }
    }

    if (editing) {
      if (!form.email.trim()) {
        setToast({ message: "Email is required", type: "error" });
        return;
      }
      if (
        form.password &&
        form.password.length > 0 &&
        form.password.length < 6
      ) {
        setToast({
          message: "New password must be at least 6 characters",
          type: "error",
        });
        return;
      }
    }

    if (editing && form.end_date) {
      if (!terminateReason.trim() || terminateReason.length < 5) {
        setToast({
          message: "Termination reason required (min 5 characters)",
          type: "error",
        });
        return;
      }
    }

    setSaving(true);
    try {
      const finalForm = {
        ...form,
        work_mode: form.work_mode || "OFFICE",
        intern_category:
          form.employment_type === "INTERN"
            ? form.intern_category || "STANDARD"
            : null,
        pf_applicable: deductionToggles.pf,
        esi_applicable: deductionToggles.esi,
        pt_applicable: deductionToggles.pt,
        tds_applicable: deductionToggles.tds,
      };

      if (editing) {
        if (form.end_date) {
          await api.terminateEmployee(editing._id, {
            terminate_date: form.end_date,
            reason: terminateReason.trim(),
          });
        }

        const updateData = { ...finalForm };
        if (updateData.employee_code) {
          updateData.employee_code = updateData.employee_code.trim().toUpperCase();
        }

        if (!updateData.password || !updateData.password.trim()) {
          delete updateData.password;
        }

        if (form.end_date) {
          delete updateData.end_date;
        }

        if (
          updateData.total_salary === "" ||
          updateData.total_salary === null ||
          updateData.total_salary === undefined
        ) {
          delete updateData.total_salary;
        }

        if (updateData.total_salary !== undefined) {
          const numSalary = parseFloat(updateData.total_salary);
          if (isNaN(numSalary)) {
            delete updateData.total_salary;
          } else {
            updateData.total_salary = numSalary;
          }
        }

        if (!updateData.intern_end_date) {
          delete updateData.intern_end_date;
        }

        if (Object.keys(updateData).length > 0) {
          await api.updateEmployee(editing._id, updateData);
        }

        const msg = form.end_date
          ? `${editing.first_name} terminated successfully.`
          : "Employee updated successfully.";

        setToast({ message: msg, type: "success" });
      } else {
        await api.createEmployee(finalForm);
        setToast({
          message: `Employee created! Login: ${form.email} / ${form.password}`,
          type: "success",
        });
      }

      setModalOpen(false);
      setPtPreview(null);
      setTerminateReason("");
      load();
    } catch (err) {
      setToast({
        message: err.response?.data?.error || "Operation failed",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActiveStatus = async (emp) => {
    const nextStatus = emp.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const actionLabel = nextStatus === "INACTIVE" ? "deactivate" : "activate";
    if (
      !window.confirm(
        `Are you sure you want to ${actionLabel} ${emp.first_name} ${emp.last_name}?`
      )
    ) {
      return;
    }

    setTogglingId(emp._id);
    try {
      if (nextStatus === "INACTIVE" && typeof api.deactivateEmployee === "function") {
        await api.deactivateEmployee(emp._id);
      } else if (nextStatus === "ACTIVE" && typeof api.reactivateEmployee === "function") {
        await api.reactivateEmployee(emp._id);
      } else {
        await api.updateEmployee(emp._id, { status: nextStatus });
      }
      setToast({
        message:
          nextStatus === "INACTIVE"
            ? `${emp.first_name} deactivated. Login is now disabled.`
            : `${emp.first_name} activated. Login is now enabled.`,
        type: "success",
      });
      load();
    } catch (err) {
      setToast({
        message:
          err.response?.data?.error || `Failed to ${actionLabel} employee`,
        type: "error",
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handlePermanentDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteEmployee(deleteTarget._id);
      setToast({
        message: `${deleteTarget.first_name} ${deleteTarget.last_name} permanently deleted.`,
        type: "success",
      });
      setDeleteTarget(null);
      load();
    } catch (err) {
      setToast({
        message: err.response?.data?.error || "Failed to delete",
        type: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleReactivate = async (emp) => {
    if (!window.confirm(`Reactivate ${emp.first_name} ${emp.last_name}?`))
      return;
    try {
      await api.reactivateEmployee(emp._id);
      setToast({ message: "Employee reactivated", type: "success" });
      load();
    } catch (err) {
      setToast({
        message: err.response?.data?.error || "Failed to reactivate",
        type: "error",
      });
    }
  };

  const openEditLastDay = (emp) => {
    setEditLastDayTarget(emp);
    setEditLastDay(emp.resignation_notice_end || emp.resignation_last_day || "");
    setEditLastDayReason("");
  };

  const submitEditLastDay = async () => {
    if (!editLastDayTarget) return;
    if (!editLastDay) {
      setToast({ message: "Please select a date", type: "error" });
      return;
    }
    setEditLastDaySaving(true);
    try {
      await resignApi.editResignationNotice(
        editLastDayTarget._id,
        editLastDay,
        editLastDayReason
      );
      setToast({ message: "Last working day updated", type: "success" });
      setEditLastDayTarget(null);
      load();
    } catch (err) {
      setToast({
        message: err.response?.data?.error || "Failed to update",
        type: "error",
      });
    } finally {
      setEditLastDaySaving(false);
    }
  };

  const openConfirmModal = (emp) => {
    setConfirmEmp(emp);
    const s = emp.salary || {};
    setConfirmForm({
      employment_type: "PERMANENT",
      confirmation_date: new Date().toISOString().slice(0, 10),
      new_salary: s.total || "",
      new_designation_id: "",
      notes: "",
    });
    setConfirmModal(true);
  };

  const handleConfirm = async () => {
    if (!confirmEmp) return;
    setConfirmSaving(true);
    try {
      await api.confirmEmployee(confirmEmp._id, {
        ...confirmForm,
        new_salary: confirmForm.new_salary
          ? parseFloat(confirmForm.new_salary)
          : null,
      });
      setToast({
        message: `${confirmEmp.first_name} confirmed as PERMANENT!`,
        type: "success",
      });
      setConfirmModal(false);
      load();
    } catch (err) {
      setToast({
        message: err.response?.data?.error || "Failed to confirm",
        type: "error",
      });
    } finally {
      setConfirmSaving(false);
    }
  };

  const today = new Date().toISOString().split("T")[0];

  const getTypeBadge = (type) => {
    const t = type || "PERMANENT";
    const styles = {
      INTERN: { bg: "#fef3c7", color: "#92400e", label: "Intern" },
      PROBATION: { bg: "#dbeafe", color: "#1e40af", label: "Probation" },
      PERMANENT: { bg: "#dcfce7", color: "#166534", label: "Permanent" },
    };
    const s = styles[t] || styles.PERMANENT;
    return (
      <span
        style={{
          padding: "3px 10px",
          borderRadius: 20,
          fontSize: 11,
          fontWeight: 700,
          background: s.bg,
          color: s.color,
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
        }}
      >
        <GraduationCap size={10} />
        {s.label}
      </span>
    );
  };

  const canConfirm = (emp) =>
    ["INTERN", "PROBATION"].includes(emp.employment_type) &&
    emp.status === "ACTIVE";

  return (
    <Layout>
      <div style={{ fontFamily: FONT }}>
        {/* Header */}
        <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
          <div>
            <h1 className="erp-page-title">Employees</h1>
            <p className="erp-page-subtitle mb-0">
              Manage your organization employees
            </p>
          </div>
          <button className="erp-btn erp-btn-primary" onClick={openAdd}>
            <UserPlus size={15} /> Add Employee
          </button>
        </div>

        {/* Filters */}
        <div className="erp-card mb-3" style={{ padding: 12 }}>
          <div className="row g-2">
            <div className="col-12 col-md-4">
              <div className="erp-input-wrapper">
                <Search size={16} className="erp-input-icon" />
                <input
                  className="erp-input"
                  placeholder="Search name, email, code..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ fontFamily: FONT }}
                />
              </div>
            </div>
            <div className="col-6 col-md-2">
              <select
                className="erp-input"
                value={filterDept}
                onChange={(e) => setFilterDept(e.target.value)}
                style={{ fontFamily: FONT }}
              >
                <option value="">All Depts</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6 col-md-2">
              <select
                className="erp-input"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                style={{ fontFamily: FONT }}
              >
                <option value="">All Types</option>
                <option value="INTERN">Intern</option>
                <option value="PROBATION">Probation</option>
                <option value="PERMANENT">Permanent</option>
              </select>
            </div>
            <div className="col-12 col-md-4">
              <select
                className="erp-input"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                style={{ fontFamily: FONT }}
              >
                <option value="ACTIVE">Active Employees</option>
                <option value="RESIGNED">Resigned Employees</option>
                <option value="TERMINATED">Terminated Employees</option>
                <option value="INACTIVE">Inactive / Deactivated</option>
                <option value="">All Employees</option>
              </select>
            </div>
          </div>
        </div>

        {/* List */}
        {loading ? (
          <div className="erp-card text-center py-5" style={{ color: "#6b7280" }}>
            <div className="spinner-border spinner-border-sm me-2" />
            Loading employees...
          </div>
        ) : items.length === 0 ? (
          <div className="erp-card text-center py-5">
            <UserPlus size={42} color="#d1d5db" style={{ marginBottom: 12 }} />
            <h5 style={{ fontWeight: 600 }}>
              {search || filterDept || filterType || filterStatus !== "ACTIVE"
                ? "No employees found"
                : "No employees yet"}
            </h5>
          </div>
        ) : (
          <>
            {/* Desktop View */}
            <div
              className="erp-card d-none d-lg-block"
              style={{ padding: 0, overflow: "hidden" }}
            >
              <div className="table-responsive">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Code</th>
                      <th>Type</th>
                      <th>Department</th>
                      <th>Designation</th>
                      <th>Shift</th>
                      <th>Contact</th>
                      <th>Status</th>
                      <th style={{ width: 160 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((emp) => {
                      const isResigned = emp.status === "RESIGNED";
                      const isTerminated = emp.status === "TERMINATED";
                      const isInactive = emp.status === "INACTIVE";
                      const isFinal = isResigned || isTerminated || isInactive;
                      const isBusy = togglingId === emp._id;

                      return (
                        <tr
                          key={emp._id}
                          style={{ opacity: isFinal ? 0.75 : 1 }}
                        >
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              {emp.profile_picture_url ? (
                                <div
                                  style={{
                                    width: 36,
                                    height: 36,
                                    borderRadius: "50%",
                                    backgroundImage: `url(${getProfilePicUrl(
                                      emp.profile_picture_url
                                    )})`,
                                    backgroundSize: "cover",
                                    backgroundPosition: "center",
                                    border: isTerminated
                                      ? "2px solid #dc2626"
                                      : isResigned
                                      ? "2px solid #a78bfa"
                                      : isInactive
                                      ? "2px solid #9ca3af"
                                      : "2px solid #e0e7ff",
                                    flexShrink: 0,
                                    opacity: isFinal ? 0.6 : 1,
                                  }}
                                />
                              ) : (
                                <div
                                  className="erp-avatar"
                                  style={
                                    isTerminated
                                      ? { background: "#dc2626" }
                                      : isResigned
                                      ? { background: "#a78bfa" }
                                      : isInactive
                                      ? { background: "#9ca3af" }
                                      : {}
                                  }
                                >
                                  {emp.first_name?.[0]}
                                  {emp.last_name?.[0]}
                                </div>
                              )}
                              <div>
                                <div style={{ fontWeight: 600 }}>
                                  {emp.first_name} {emp.last_name}
                                </div>
                                <div
                                  style={{
                                    fontSize: 12,
                                    color: "#6b7280",
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 4,
                                  }}
                                >
                                  <Mail size={11} />
                                  {emp.email || "—"}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td>
                            <span className="erp-badge erp-badge-gray">
                              <Hash size={11} />
                              {emp.employee_code}
                            </span>
                          </td>

                          <td>{getTypeBadge(emp.employment_type)}</td>

                          <td>
                            {emp.department_name ? (
                              <span className="erp-badge erp-badge-blue">
                                <Building2 size={11} />
                                {emp.department_name}
                              </span>
                            ) : (
                              <span style={{ color: "#9ca3af" }}>•</span>
                            )}
                          </td>

                          <td>
                            {emp.designation_title ? (
                              <span
                                className="erp-badge"
                                style={{
                                  background: "#fef3c7",
                                  color: "#92400e",
                                  fontWeight: 600,
                                }}
                              >
                                <Briefcase size={11} />
                                {emp.designation_title}
                              </span>
                            ) : (
                              <span style={{ color: "#9ca3af" }}>•</span>
                            )}
                          </td>

                          <td>
                            {emp.shift_name ? (
                              <div>
                                <div
                                  style={{
                                    fontSize: 12,
                                    fontWeight: 600,
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 4,
                                  }}
                                >
                                  <Clock size={11} color="#4f46e5" />
                                  {emp.shift_name}
                                </div>
                                {emp.shift_start && emp.shift_end && (
                                  <div
                                    style={{
                                      fontSize: 10.5,
                                      color: "#94a3b8",
                                    }}
                                  >
                                    {formatTime12(emp.shift_start)} •{" "}
                                    {formatTime12(emp.shift_end)}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span style={{ color: "#94a3b8", fontSize: 12 }}>
                                Default
                              </span>
                            )}
                          </td>

                          <td style={{ minWidth: 120 }}>
                            {emp.phone ? (
                              <span
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 4,
                                  fontSize: 12.5,
                                  color: "#6b7280",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                <Phone size={12} style={{ flexShrink: 0 }} />
                                {emp.phone}
                              </span>
                            ) : (
                              <span style={{ color: "#94a3b8" }}>•</span>
                            )}
                          </td>

                          <td>
                            {emp.status === "ACTIVE" && (
                              <span className="erp-badge erp-badge-green">● Active</span>
                            )}
                            {isResigned && (
                              <span
                                className="erp-badge"
                                style={{
                                  background: "#ede9fe",
                                  color: "#6d28d9",
                                  fontWeight: 700,
                                }}
                              >● Resigned</span>
                            )}
                            {isTerminated && (
                              <span
                                className="erp-badge"
                                style={{
                                  background: "#fee2e2",
                                  color: "#991b1b",
                                  fontWeight: 700,
                                }}
                              >● Terminated</span>
                            )}
                            {isInactive && (
                              <span className="erp-badge erp-badge-gray">● Inactive</span>
                            )}
                          </td>

                          <td>
                            <div className="d-flex gap-1">
                              <button
                                className="erp-icon-btn"
                                onClick={() => setDetailsTarget(emp)}
                                title="View Details"
                                style={{ color: "#4f46e5" }}
                              >
                                <Eye size={14} />
                              </button>

                              {canConfirm(emp) && (
                                <button
                                  className="erp-icon-btn"
                                  onClick={() => openConfirmModal(emp)}
                                  title="Confirm as Permanent"
                                  style={{
                                    color: "#166534",
                                    background: "#dcfce7",
                                  }}
                                >
                                  <CheckCircle2 size={14} />
                                </button>
                              )}

                              {emp.status === "ACTIVE" && (
                                <button
                                  className="erp-icon-btn"
                                  onClick={() => openEdit(emp)}
                                  title="Edit"
                                >
                                  <Edit2 size={14} />
                                </button>
                              )}

                              {emp.status === "ACTIVE" && (
                                <button
                                  className="erp-icon-btn"
                                  onClick={() => handleToggleActiveStatus(emp)}
                                  disabled={isBusy}
                                  title="Deactivate Employee (Block Login)"
                                  style={{
                                    color: "#b45309",
                                    background: "#fef3c7",
                                  }}
                                >
                                  <PowerOff size={14} />
                                </button>
                              )}

                              {isInactive && (
                                <button
                                  className="erp-icon-btn"
                                  onClick={() => handleToggleActiveStatus(emp)}
                                  disabled={isBusy}
                                  title="Activate Employee (Allow Login)"
                                  style={{
                                    color: "#059669",
                                    background: "#d1fae5",
                                  }}
                                >
                                  <Power size={14} />
                                </button>
                              )}

                              <button
                                className="erp-icon-btn"
                                onClick={() => setDeleteTarget(emp)}
                                title="Permanently Delete (Data lost)"
                                style={{
                                  color: "#991b1b",
                                  background: "#fecaca",
                                }}
                              >
                                <XCircle size={14} />
                              </button>

                              {isResigned && (
                                <button
                                  className="erp-icon-btn"
                                  onClick={() => openEditLastDay(emp)}
                                  title="Edit Last Working Day"
                                  style={{
                                    color: "#7c3aed",
                                    background: "#ede9fe",
                                  }}
                                >
                                  <Calendar size={14} />
                                </button>
                              )}

                              {isTerminated && (
                                <button
                                  className="erp-icon-btn"
                                  onClick={() => handleReactivate(emp)}
                                  title="Reactivate"
                                  style={{ color: "#059669" }}
                                >
                                  <UserCheck size={14} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile View */}
            <div className="d-lg-none">
              {items.map((emp) => {
                const isResigned = emp.status === "RESIGNED";
                const isTerminated = emp.status === "TERMINATED";
                const isInactive = emp.status === "INACTIVE";
                const isFinal = isResigned || isTerminated || isInactive;
                const isBusy = togglingId === emp._id;

                return (
                  <div
                    key={emp._id}
                    className="erp-card mb-2"
                    style={{
                      padding: 14,
                      opacity: isFinal ? 0.8 : 1,
                      fontFamily: FONT,
                    }}
                  >
                    <div className="d-flex align-items-start gap-3 mb-3">
                      {emp.profile_picture_url ? (
                        <div
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: "50%",
                            backgroundImage: `url(${getProfilePicUrl(
                              emp.profile_picture_url
                            )})`,
                            backgroundSize: "cover",
                            backgroundPosition: "center",
                            border: isTerminated
                              ? "2px solid #dc2626"
                              : isResigned
                              ? "2px solid #a78bfa"
                              : isInactive
                              ? "2px solid #9ca3af"
                              : "2px solid #e0e7ff",
                            flexShrink: 0,
                          }}
                        />
                      ) : (
                        <div
                          className="erp-avatar"
                          style={{
                            width: 48,
                            height: 48,
                            fontSize: 16,
                            ...(isTerminated
                              ? { background: "#dc2626" }
                              : isResigned
                              ? { background: "#a78bfa" }
                              : isInactive
                              ? { background: "#9ca3af" }
                              : {}),
                          }}
                        >
                          {emp.first_name?.[0]}
                          {emp.last_name?.[0]}
                        </div>
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: 15,
                            marginBottom: 2,
                          }}
                        >
                          {emp.first_name} {emp.last_name}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: "#6b7280",
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          <Mail size={11} style={{ flexShrink: 0 }} />
                          <span
                            style={{
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {emp.email || "—"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="d-flex gap-2 align-items-center mb-3 flex-wrap">
                      {emp.status === "ACTIVE" && (
                        <span className="erp-badge erp-badge-green">● Active</span>
                      )}
                      {isResigned && (
                        <span
                          className="erp-badge"
                          style={{
                            background: "#ede9fe",
                            color: "#6d28d9",
                            fontWeight: 700,
                          }}
                        >● Resigned</span>
                      )}
                      {isTerminated && (
                        <span
                          className="erp-badge"
                          style={{
                            background: "#fee2e2",
                            color: "#991b1b",
                            fontWeight: 700,
                          }}
                        >● Terminated</span>
                      )}
                      {isInactive && (
                        <span className="erp-badge erp-badge-gray">● Inactive</span>
                      )}
                      {getTypeBadge(emp.employment_type)}
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: "8px 12px",
                        marginBottom: 12,
                        fontSize: 12.5,
                      }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize: 10,
                            color: "#94a3b8",
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: 0.3,
                          }}
                        >
                          Code
                        </div>
                        <div style={{ fontWeight: 600, marginTop: 2 }}>
                          {emp.employee_code}
                        </div>
                      </div>
                      <div>
                        <div
                          style={{
                            fontSize: 10,
                            color: "#94a3b8",
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: 0.3,
                          }}
                        >
                          Department
                        </div>
                        <div style={{ fontWeight: 600, marginTop: 2 }}>
                          {emp.department_name || "—"}
                        </div>
                      </div>
                      <div>
                        <div
                          style={{
                            fontSize: 10,
                            color: "#94a3b8",
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: 0.3,
                          }}
                        >
                          Designation
                        </div>
                        <div style={{ fontWeight: 600, marginTop: 2 }}>
                          {emp.designation_title || "—"}
                        </div>
                      </div>
                      <div>
                        <div
                          style={{
                            fontSize: 10,
                            color: "#94a3b8",
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: 0.3,
                          }}
                        >
                          Shift
                        </div>
                        <div style={{ fontWeight: 600, marginTop: 2 }}>
                          {emp.shift_name || "Default"}
                        </div>
                      </div>
                      <div>
                        <div
                          style={{
                            fontSize: 10,
                            color: "#94a3b8",
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: 0.3,
                          }}
                        >
                          Phone
                        </div>
                        <div style={{ fontWeight: 600, marginTop: 2 }}>
                          {emp.phone || "—"}
                        </div>
                      </div>
                      <div>
                        <div
                          style={{
                            fontSize: 10,
                            color: "#94a3b8",
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: 0.3,
                          }}
                        >
                          Joined
                        </div>
                        <div style={{ fontWeight: 600, marginTop: 2 }}>
                          {formatDateTime(emp.date_of_joining).split(",")[0]}
                        </div>
                      </div>
                    </div>

                    <div
                      className="d-flex gap-2"
                      style={{
                        paddingTop: 12,
                        borderTop: "1px solid #f1f5f9",
                        flexWrap: "wrap",
                      }}
                    >
                      <button
                        className="erp-btn erp-btn-outline flex-fill"
                        onClick={() => setDetailsTarget(emp)}
                        style={{
                          fontFamily: FONT,
                          fontSize: 13,
                          padding: "8px",
                          justifyContent: "center",
                        }}
                      >
                        <Eye size={14} /> View
                      </button>

                      {canConfirm(emp) && (
                        <button
                          className="erp-btn flex-fill"
                          onClick={() => openConfirmModal(emp)}
                          style={{
                            fontFamily: FONT,
                            fontSize: 13,
                            padding: "8px",
                            justifyContent: "center",
                            background: "#dcfce7",
                            color: "#166534",
                            border: "1px solid #86efac",
                          }}
                        >
                          <CheckCircle2 size={14} /> Confirm
                        </button>
                      )}

                      {emp.status === "ACTIVE" && (
                        <button
                          className="erp-btn erp-btn-outline flex-fill"
                          onClick={() => openEdit(emp)}
                          style={{
                            fontFamily: FONT,
                            fontSize: 13,
                            padding: "8px",
                            justifyContent: "center",
                          }}
                        >
                          <Edit2 size={14} /> Edit
                        </button>
                      )}

                      {emp.status === "ACTIVE" && (
                        <button
                          className="erp-btn flex-fill"
                          onClick={() => handleToggleActiveStatus(emp)}
                          disabled={isBusy}
                          style={{
                            fontFamily: FONT,
                            fontSize: 13,
                            padding: "8px",
                            justifyContent: "center",
                            background: "#fef3c7",
                            color: "#b45309",
                            border: "1px solid #fde68a",
                          }}
                        >
                          <PowerOff size={14} /> Deactivate
                        </button>
                      )}

                      {isInactive && (
                        <button
                          className="erp-btn flex-fill"
                          onClick={() => handleToggleActiveStatus(emp)}
                          disabled={isBusy}
                          style={{
                            fontFamily: FONT,
                            fontSize: 13,
                            padding: "8px",
                            justifyContent: "center",
                            background: "#d1fae5",
                            color: "#059669",
                            border: "1px solid #a7f3d0",
                          }}
                        >
                          <Power size={14} /> Activate
                        </button>
                      )}

                      <button
                        className="erp-btn flex-fill"
                        onClick={() => setDeleteTarget(emp)}
                        style={{
                          fontFamily: FONT,
                          fontSize: 13,
                          padding: "8px",
                          justifyContent: "center",
                          background: "#fecaca",
                          color: "#991b1b",
                          border: "1px solid #f87171",
                        }}
                      >
                        <XCircle size={14} /> Delete
                      </button>

                      {isTerminated && (
                        <button
                          className="erp-btn erp-btn-primary flex-fill"
                          onClick={() => handleReactivate(emp)}
                          style={{
                            fontFamily: FONT,
                            fontSize: 13,
                            padding: "8px",
                            justifyContent: "center",
                          }}
                        >
                          <UserCheck size={14} /> Reactivate
                        </button>
                      )}

                      {isResigned && (
                        <button
                          className="erp-btn erp-btn-outline flex-fill"
                          onClick={() => openEditLastDay(emp)}
                          style={{
                            fontFamily: FONT,
                            fontSize: 13,
                            padding: "8px",
                            justifyContent: "center",
                            color: "#7c3aed",
                            borderColor: "#c4b5fd",
                          }}
                        >
                          <Calendar size={14} /> Edit LWD
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <EmployeeDetailsModal
        open={!!detailsTarget}
        employee={detailsTarget}
        onClose={() => setDetailsTarget(null)}
      />

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Employee" : "Add New Employee"}
        footer={
          <>
            <button
              className="erp-btn erp-btn-outline"
              onClick={() => setModalOpen(false)}
              style={{ fontFamily: FONT }}
            >
              Cancel
            </button>
            <button
              className="erp-btn erp-btn-primary"
              onClick={handleSubmit}
              disabled={saving}
              style={{ fontFamily: FONT }}
            >
              {saving
                ? "Saving..."
                : editing && form.end_date
                ? "Terminate Employee"
                : editing
                ? "Update"
                : "Create Employee"}
            </button>
          </>
        }
      >
        <form onSubmit={handleSubmit}>
          <div className="row g-3">
            <div className="col-12 col-sm-6">
              <label className="erp-label">First Name *</label>
              <input
                className="erp-input"
                placeholder="John"
                value={form.first_name}
                onChange={(e) =>
                  setForm({ ...form, first_name: e.target.value })
                }
                autoFocus
                required
                style={{ fontFamily: FONT }}
              />
            </div>
            <div className="col-12 col-sm-6">
              <label className="erp-label">Last Name *</label>
              <input
                className="erp-input"
                placeholder="Doe"
                value={form.last_name}
                onChange={(e) =>
                  setForm({ ...form, last_name: e.target.value })
                }
                required
                style={{ fontFamily: FONT }}
              />
            </div>

            <div className="col-12">
              <label className="erp-label">
                Email (Login ID) {!editing && "*"}
              </label>
              <input
                type="email"
                className="erp-input"
                placeholder="john@company.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
                style={{ fontFamily: FONT }}
              />
            </div>

            {!editing ? (
              <div className="col-12">
                <label className="erp-label">Password *</label>
                <input
                  type="text"
                  className="erp-input"
                  placeholder="Min 6 characters"
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  required
                  minLength={6}
                  style={{ fontFamily: FONT }}
                />
              </div>
            ) : (
              <div className="col-12">
                <label className="erp-label">
                  New Password{" "}
                  <span style={{ color: "#9ca3af", fontWeight: 400 }}>
                    (optional • leave blank to keep current)
                  </span>
                </label>
                <input
                  type="text"
                  className="erp-input"
                  placeholder="Enter new password only if you want to change"
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  minLength={6}
                  style={{ fontFamily: FONT }}
                />
                <small style={{ color: "#9ca3af", fontSize: 11 }}>
                  Leave blank to keep the current password
                </small>
              </div>
            )}

            <div className="col-12 col-sm-6">
              <label className="erp-label">Employee Code *</label>
              <input
                className="erp-input"
                placeholder={
                  form.employment_type === "INTERN" ? "QTINT001" : "EMP001"
                }
                value={form.employee_code}
                onChange={(e) =>
                  setForm({
                    ...form,
                    employee_code: e.target.value.toUpperCase(),
                  })
                }
                required
                style={{ fontFamily: FONT }}
              />
            </div>

            <div className="col-12 col-sm-6">
              <label className="erp-label">Employment Type *</label>
              <select
                className="erp-input"
                value={form.employment_type}
                onChange={async (e) => {
                  const nextType = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    employment_type: nextType,
                    work_mode: nextType === "INTERN" ? "WFH" : "OFFICE",
                    intern_category:
                      nextType === "INTERN"
                        ? prev.intern_category || "STANDARD"
                        : "",
                  }));
                  if (!editing) {
                    await fetchNextCodeForType(nextType);
                  }
                }}
                style={{ fontFamily: FONT }}
              >
                <option value="PERMANENT">Permanent</option>
                <option value="PROBATION">Probation</option>
                <option value="INTERN">Intern</option>
              </select>
            </div>

            <div className="col-12 col-sm-6">
              <label className="erp-label">Work Mode *</label>
              <select
                className="erp-input"
                value={form.work_mode || "OFFICE"}
                onChange={(e) => setForm({ ...form, work_mode: e.target.value })}
                style={{ fontFamily: FONT }}
              >
                <option value="OFFICE">Office</option>
                <option value="WFH">Work From Home (WFH)</option>
              </select>
            </div>

            {form.employment_type === "INTERN" && (
              <div className="col-12 col-sm-6">
                <label className="erp-label">Intern Category *</label>
                <select
                  className="erp-input"
                  value={form.intern_category || "STANDARD"}
                  onChange={(e) =>
                    setForm({ ...form, intern_category: e.target.value })
                  }
                  style={{ fontFamily: FONT }}
                >
                  <option value="STANDARD">
                    Standard Intern (Convert to Permanent)
                  </option>
                  <option value="SPECIFIC">Specific Intern</option>
                </select>
              </div>
            )}

            <div className="col-12 col-sm-6">
              <label className="erp-label">Phone</label>
              <input
                className="erp-input"
                placeholder="+91 98765 43210"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                style={{ fontFamily: FONT }}
              />
            </div>

            <div className="col-12 col-sm-6">
              <label className="erp-label">Department</label>
              <select
                className="erp-input"
                value={form.department_id}
                onChange={(e) =>
                  setForm({ ...form, department_id: e.target.value })
                }
                style={{ fontFamily: FONT }}
              >
                <option value="">Select Department</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-12 col-sm-6">
              <label className="erp-label">Designation</label>
              <select
                className="erp-input"
                value={form.designation_id}
                onChange={(e) =>
                  setForm({ ...form, designation_id: e.target.value })
                }
                style={{ fontFamily: FONT }}
              >
                <option value="">Select Designation</option>
                {designations.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.title} {d.code ? `(${d.code})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-12 col-sm-6">
              <label className="erp-label">Assign Shift</label>
              <select
                className="erp-input"
                value={form.shift_id}
                onChange={(e) =>
                  setForm({ ...form, shift_id: e.target.value })
                }
                style={{ fontFamily: FONT }}
              >
                <option value="">• Use company default •</option>
                {shifts.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({formatTime12(s.start_time)} -{" "}
                    {formatTime12(s.end_time)})
                  </option>
                ))}
              </select>
            </div>

            <div className="col-12 col-sm-6">
              <label className="erp-label">Insurance</label>
              <select
                className="erp-input"
                value={form.insurance_id}
                onChange={(e) =>
                  setForm({ ...form, insurance_id: e.target.value })
                }
                style={{ fontFamily: FONT }}
              >
                <option value="">• No insurance •</option>
                {insurances.map((ins) => (
                  <option key={ins._id} value={ins._id}>
                    {ins.name} • ₹{ins.monthly_premium}
                    {Number(ins.annual_amount || 0).toLocaleString("en-IN")}
                    /year
                  </option>
                ))}
              </select>
              {selectedInsurance && (
                <small
                  style={{
                    color: "#059669",
                    fontSize: 11,
                    display: "block",
                    marginTop: 4,
                  }}
                >
                  Monthly deduction: ₹{monthlyInsurance.toFixed(2)}
                </small>
              )}
            </div>

            <div className="col-12">
              <label className="erp-label">Address</label>
              <textarea
                className="erp-input"
                rows={2}
                placeholder="Optional"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                style={{ resize: "vertical", fontFamily: FONT }}
              />
            </div>

            {/* ? NEW: Personal Details Section */}
            <div className="col-12 mt-3">
              <h6 style={{ fontWeight: 700, color: "#4f46e5", marginBottom: 12 }}>Personal Details</h6>
            </div>

            <div className="col-12 col-md-4">
              <label className="erp-label">Date of Birth</label>
              <DobCalendarInput
                value={form.dob}
                onChange={(val) => setForm({ ...form, dob: val })}
              />
            </div>

            <div className="col-12 col-md-4">
              <label className="erp-label">Gender</label>
              <select
                className="erp-input"
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                style={{ fontFamily: FONT }}
              >
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="col-12 col-md-4">
              <label className="erp-label">Blood Group</label>
              <select
                className="erp-input"
                value={form.blood_group}
                onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                style={{ fontFamily: FONT }}
              >
                <option value="">Select Blood Group</option>
                <option value="A+">A+</option>
                <option value="A-">A-</option>
                <option value="B+">B+</option>
                <option value="B-">B-</option>
                <option value="O+">O+</option>
                <option value="O-">O-</option>
                <option value="AB+">AB+</option>
                <option value="AB-">AB-</option>
              </select>
            </div>

            {/* ? NEW: Bank Details Section */}
            <div className="col-12 mt-3">
              <h6 style={{ fontWeight: 700, color: "#4f46e5", marginBottom: 12 }}>Bank Details</h6>
            </div>

            <div className="col-12 col-md-4">
              <label className="erp-label">Bank Account No</label>
              <input
                className="erp-input"
                value={form.bank_account_no}
                onChange={(e) => setForm({ ...form, bank_account_no: e.target.value })}
                placeholder="e.g., 1234567890"
                style={{ fontFamily: FONT }}
              />
            </div>

            <div className="col-12 col-md-4">
              <label className="erp-label">Bank Name</label>
              <input
                className="erp-input"
                value={form.bank_name}
                onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                placeholder="e.g., SBI, HDFC"
                style={{ fontFamily: FONT }}
              />
            </div>

            <div className="col-12 col-md-4">
              <label className="erp-label">IFSC Code</label>
              <input
                className="erp-input"
                value={form.ifsc_code}
                onChange={(e) => setForm({ ...form, ifsc_code: e.target.value })}
                placeholder="e.g., SBIN0001234"
                style={{ fontFamily: FONT }}
              />
            </div>

            {/* ? NEW: Emergency Contact Section */}
            <div className="col-12 mt-3">
              <h6 style={{ fontWeight: 700, color: "#4f46e5", marginBottom: 12 }}>Emergency Contact</h6>
            </div>

            <div className="col-12 col-md-4">
              <label className="erp-label">Contact Name</label>
              <input
                className="erp-input"
                value={form.emergency_name}
                onChange={(e) => setForm({ ...form, emergency_name: e.target.value })}
                placeholder="e.g., Jane Doe"
                style={{ fontFamily: FONT }}
              />
            </div>

            <div className="col-12 col-md-4">
              <label className="erp-label">Contact Phone</label>
              <input
                className="erp-input"
                value={form.emergency_phone}
                onChange={(e) => setForm({ ...form, emergency_phone: e.target.value })}
                placeholder="e.g., 9876543210"
                style={{ fontFamily: FONT }}
              />
            </div>

            <div className="col-12 col-md-4">
              <label className="erp-label">Relationship</label>
              <select
                className="erp-input"
                value={form.emergency_relation}
                onChange={(e) => setForm({ ...form, emergency_relation: e.target.value })}
                style={{ fontFamily: FONT }}
              >
                <option value="">Select Relation</option>
                <option value="Father">Father</option>
                <option value="Mother">Mother</option>
                <option value="Spouse">Spouse</option>
                <option value="Sibling">Sibling</option>
                <option value="Friend">Friend</option>
              </select>
            </div>

            {/* Date of Joining */}
            <div className="col-12 col-sm-6">
              <label className="erp-label">Date of Joining</label>
              <input
                type="date"
                className="erp-input"
                value={form.date_of_joining}
                onChange={(e) =>
                  setForm({ ...form, date_of_joining: e.target.value })
                }
                style={{ fontFamily: FONT }}
              />
            </div>

            {form.employment_type === "INTERN" && (
              <div className="col-12 col-sm-6">
                <label className="erp-label">
                  Intern End Date (Expected Confirmation)
                </label>
                <input
                  type="date"
                  className="erp-input"
                  value={form.intern_end_date}
                  onChange={(e) =>
                    setForm({ ...form, intern_end_date: e.target.value })
                  }
                  min={form.date_of_joining}
                  style={{ fontFamily: FONT }}
                />
                <small style={{ color: "#9ca3af", fontSize: 11 }}>
                  Reminder date for confirming as Permanent
                </small>
              </div>
            )}

            {/* End Date • Only in EDIT mode */}
            {editing && (
              <div className="col-12 col-sm-6">
                <label className="erp-label">
                  End Date{" "}
                  <span style={{ color: "#dc2626", fontWeight: 600 }}>
                    (= Terminate Employee)
                  </span>
                </label>
                <input
                  type="date"
                  className="erp-input"
                  value={form.end_date}
                  onChange={(e) =>
                    setForm({ ...form, end_date: e.target.value })
                  }
                  min={form.date_of_joining}
                  style={{ fontFamily: FONT }}
                />
                <small style={{ color: "#9ca3af", fontSize: 11 }}>
                  Setting a date will terminate this employee
                </small>
              </div>
            )}

            {/* ? NEW: Termination Reason • only when end_date set */}
            {editing && form.end_date && (
              <div className="col-12">
                <div
                  style={{
                    padding: 14,
                    background: "#fef2f2",
                    border: "1px solid #fecaca",
                    borderRadius: 10,
                    marginBottom: 12,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 8,
                      fontSize: 13,
                      color: "#991b1b",
                      fontFamily: FONT,
                      lineHeight: 1.5,
                    }}
                  >
                    <AlertTriangle
                      size={16}
                      style={{ flexShrink: 0, marginTop: 2 }}
                    />
                    <div>
                      <strong>Termination:</strong> Employee will be marked{" "}
                      <strong>TERMINATED</strong> on{" "}
                      <strong>
                        {new Date(form.end_date).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </strong>{" "}
                      and cannot login.
                    </div>
                  </div>
                </div>

                <label className="erp-label">
                  Reason for Termination <span style={{ color: "#dc2626" }}>*</span>
                </label>
                <textarea
                  className="erp-input"
                  rows={3}
                  placeholder="e.g., Performance issues, Policy violation, End of project..."
                  value={terminateReason}
                  onChange={(e) => setTerminateReason(e.target.value)}
                  style={{ resize: "vertical", fontFamily: FONT }}
                  required
                />
                <small style={{ color: "#9ca3af", fontSize: 11 }}>
                  Minimum 5 characters required
                </small>
              </div>
            )}

            {/* SALARY SECTION */}
            <div className="col-12">
              <div
                style={{
                  padding: 16,
                  background: "#eef2ff",
                  borderRadius: 10,
                  border: "1px solid #c7d2fe",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: "#4338ca",
                    textTransform: "uppercase",
                    letterSpacing: 0.6,
                    marginBottom: 12,
                  }}
                >
                  💼 Monthly Salary
                </div>

                <div className="row g-3">
                  <div className="col-12 col-md-6">
                    <label className="erp-label">
                      Total Monthly Salary (₹) {!editing && "*"}
                    </label>
                    <input
                      type="number"
                      className="erp-input"
                      placeholder="e.g., 15000"
                      value={form.total_salary}
                      onChange={(e) =>
                        setForm({ ...form, total_salary: e.target.value })
                      }
                      style={{
                        fontSize: 16,
                        fontWeight: 700,
                        fontFamily: FONT,
                      }}
                    />
                  </div>
                </div>

                {payrollSettings && form.total_salary > 0 && (
                  <div
                    style={{
                      marginTop: 14,
                      paddingTop: 14,
                      borderTop: "1px solid #c7d2fe",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: "#4338ca",
                        textTransform: "uppercase",
                        letterSpacing: 0.4,
                        marginBottom: 10,
                      }}
                    >
                      Auto-Calculated Breakup
                    </div>

                    {(() => {
                      const total = parseFloat(form.total_salary) || 0;
                      const basic =
                        (total * (payrollSettings.basic_percent || 0)) / 100;
                      const hra =
                        (basic * (payrollSettings.hra_percent_of_basic || 0)) /
                        100;
                      const special = total - basic - hra;
                      const pf =
                        (basic * (payrollSettings.pf_percent || 0)) / 100;
                      const esi =
                        (total * (payrollSettings.esi_percent || 0)) / 100;
                      const pt = ptPreview?.professional_tax ?? 0;
                      const sixMonthGross = ptPreview?.six_month_gross ?? 0;
                      const tds =
                        (total * (payrollSettings.tds_percent || 0)) / 100;
                      const insAmt = monthlyInsurance;

                      const activePF = deductionToggles.pf ? pf : 0;
                      const activeESI = deductionToggles.esi ? esi : 0;
                      const activePT = deductionToggles.pt ? pt : 0;
                      const activeTDS = deductionToggles.tds ? tds : 0;
                      const totalDed = activePF + activeESI + activePT + activeTDS + insAmt;
                      const net = total - totalDed;

                      return (
                        <>
                          <div className="row g-2 mb-2">
                            <div className="col-6 col-md-3">
                              <MiniBox
                                label="Basic"
                                value={`₹${basic.toFixed(0)}`}
                              />
                            </div>
                            <div className="col-6 col-md-3">
                              <MiniBox
                                label="HRA"
                                value={`₹${hra.toFixed(0)}`}
                              />
                            </div>
                            <div className="col-6 col-md-3">
                              <MiniBox
                                label="Special"
                                value={`₹${special.toFixed(0)}`}
                              />
                            </div>
                            <div className="col-6 col-md-3">
                              <MiniBox
                                label="Gross"
                                value={`₹${total.toFixed(0)}`}
                                highlight
                              />
                            </div>
                          </div>

                          <div
                            style={{
                              marginTop: 8,
                              padding: 10,
                              background: "#fef3c7",
                              borderRadius: 8,
                              border: "1px solid #fde68a",
                              fontSize: 11.5,
                              color: "#92400e",
                            }}
                          >
                            <div
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                color: "#92400e",
                                textTransform: "uppercase",
                                letterSpacing: 0.4,
                                marginBottom: 4,
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                              }}
                            >
                              📋 Professional Tax (6-Month Slab)
                              {ptLoading && (
                                <span
                                  className="spinner-border spinner-border-sm"
                                  style={{ width: 10, height: 10 }}
                                />
                              )}
                            </div>
                            {ptPreview ? (
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  flexWrap: "wrap",
                                  gap: 8,
                                }}
                              >
                                <span>
                                  6-Month Gross:{" "}
                                  <strong>
                                    ₹{sixMonthGross.toLocaleString("en-IN")}
                                  </strong>
                                </span>
                                <span>
                                  PT Amount:{" "}
                                  <strong style={{ color: "#dc2626" }}>
                                    ₹{pt.toLocaleString("en-IN")}
                                  </strong>
                                </span>
                              </div>
                            ) : (
                              <div style={{ color: "#a16207" }}>
                                Calculating PT slab...
                              </div>
                            )}
                          </div>

                          <div
                            style={{
                              marginTop: 8,
                              padding: 10,
                              background: "white",
                              borderRadius: 8,
                              border: "1px solid #c7d2fe",
                            }}
                          >
                            <div
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                color: "#64748b",
                                textTransform: "uppercase",
                                letterSpacing: 0.4,
                                marginBottom: 8,
                              }}
                            >
                              Monthly Deductions (Check to Apply)
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 12, color: "#64748b" }}>
                              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                                <input
                                  type="checkbox"
                                  checked={deductionToggles.pf}
                                  onChange={(e) => setDeductionToggles(prev => ({ ...prev, pf: e.target.checked }))}
                                  style={{ accentColor: "#4f46e5", width: 15, height: 15 }}
                                />
                                <span style={{ flex: 1 }}>PF</span>
                                <span style={{ fontWeight: 700, color: deductionToggles.pf ? "#dc2626" : "#9ca3af" }}>
                                  ₹{deductionToggles.pf ? pf.toFixed(0) : "0"}
                                </span>
                              </label>

                              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                                <input
                                  type="checkbox"
                                  checked={deductionToggles.esi}
                                  onChange={(e) => setDeductionToggles(prev => ({ ...prev, esi: e.target.checked }))}
                                  style={{ accentColor: "#4f46e5", width: 15, height: 15 }}
                                />
                                <span style={{ flex: 1 }}>ESI</span>
                                <span style={{ fontWeight: 700, color: deductionToggles.esi ? "#dc2626" : "#9ca3af" }}>
                                  ₹{deductionToggles.esi ? esi.toFixed(2) : "0"}
                                </span>
                              </label>

                              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                                <input
                                  type="checkbox"
                                  checked={deductionToggles.pt}
                                  onChange={(e) => setDeductionToggles(prev => ({ ...prev, pt: e.target.checked }))}
                                  style={{ accentColor: "#4f46e5", width: 15, height: 15 }}
                                />
                                <span style={{ flex: 1 }}>PT</span>
                                <span style={{ fontWeight: 700, color: deductionToggles.pt ? "#dc2626" : "#9ca3af" }}>
                                  ₹{deductionToggles.pt ? pt.toFixed(0) : "0"}
                                </span>
                              </label>

                              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                                <input
                                  type="checkbox"
                                  checked={deductionToggles.tds}
                                  onChange={(e) => setDeductionToggles(prev => ({ ...prev, tds: e.target.checked }))}
                                  style={{ accentColor: "#4f46e5", width: 15, height: 15 }}
                                />
                                <span style={{ flex: 1 }}>TDS</span>
                                <span style={{ fontWeight: 700, color: deductionToggles.tds ? "#dc2626" : "#9ca3af" }}>
                                  ₹{deductionToggles.tds ? tds.toFixed(0) : "0"}
                                </span>
                              </label>

                              {insAmt > 0 && (
                                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                                  <span style={{ width: 15 }}></span>
                                  <span style={{ flex: 1 }}>Insurance</span>
                                  <span style={{ fontWeight: 700, color: "#dc2626" }}>
                                    ₹{insAmt.toFixed(0)}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div
                              style={{
                                marginTop: 12,
                                paddingTop: 10,
                                borderTop: "1px dashed #c7d2fe",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                              }}
                            >
                              <span style={{ fontSize: 12, fontWeight: 700 }}>
                                Total Deduction
                              </span>
                              <span style={{ fontSize: 14, fontWeight: 800, color: "#dc2626" }}>
                                ₹{totalDed.toFixed(2)}
                              </span>
                            </div>
                            <div
                              style={{
                                marginTop: 6,
                                paddingTop: 6,
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                              }}
                            >
                              <span style={{ fontSize: 12, fontWeight: 700 }}>
                                Net In-Hand
                              </span>
                              <span
                                style={{
                                  fontSize: 16,
                                  fontWeight: 800,
                                  color: "#059669",
                                }}
                              >
                                ₹{net.toFixed(2)}
                              </span>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>
          </div>
        </form>
      </Modal>

      {/* CONFIRM MODAL */}
      <Modal
        open={confirmModal}
        onClose={() => setConfirmModal(false)}
        title="Confirm as Permanent"
        footer={
          <>
            <button
              className="erp-btn erp-btn-outline"
              onClick={() => setConfirmModal(false)}
              style={{ fontFamily: FONT }}
            >
              Cancel
            </button>
            <button
              className="erp-btn erp-btn-primary"
              onClick={handleConfirm}
              disabled={confirmSaving}
              style={{ fontFamily: FONT }}
            >
              <CheckCircle2 size={14} />
              {confirmSaving ? "Confirming..." : "Confirm as Permanent"}
            </button>
          </>
        }
      >
        {confirmEmp && (
          <>
            <div
              style={{
                background: "#dcfce7",
                border: "1px solid #86efac",
                color: "#166534",
                padding: 12,
                borderRadius: 8,
                marginBottom: 16,
                display: "flex",
                gap: 8,
                fontFamily: FONT,
              }}
            >
              <CheckCircle2
                size={16}
                style={{ flexShrink: 0, marginTop: 2 }}
              />
              <div style={{ fontSize: 13 }}>
                <strong>
                  {confirmEmp.first_name} {confirmEmp.last_name}
                </strong>
                <br />
                <span style={{ fontSize: 12 }}>
                  {confirmEmp.employment_type} ? PERMANENT
                </span>
              </div>
            </div>

            <div className="mb-3">
              <label className="erp-label">Confirmation Date *</label>
              <input
                type="date"
                className="erp-input"
                value={confirmForm.confirmation_date}
                onChange={(e) =>
                  setConfirmForm({
                    ...confirmForm,
                    confirmation_date: e.target.value,
                  })
                }
                style={{ fontFamily: FONT }}
              />
            </div>

            <div className="mb-3">
              <label className="erp-label">
                New Monthly Salary (₹){" "}
                <span style={{ color: "#94a3b8" }}>
                  (leave to keep same)
                </span>
              </label>
              <input
                type="number"
                className="erp-input"
                value={confirmForm.new_salary}
                onChange={(e) =>
                  setConfirmForm({
                    ...confirmForm,
                    new_salary: e.target.value,
                  })
                }
                placeholder="e.g., 20000"
                style={{ fontFamily: FONT }}
              />
            </div>

            <div className="mb-3">
              <label className="erp-label">
                New Designation (Optional)
              </label>
              <select
                className="erp-input"
                value={confirmForm.new_designation_id}
                onChange={(e) =>
                  setConfirmForm({
                    ...confirmForm,
                    new_designation_id: e.target.value,
                  })
                }
                style={{ fontFamily: FONT }}
              >
                <option value="">• Keep current •</option>
                {designations.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.title} {d.code ? `(${d.code})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="mb-3">
              <label className="erp-label">Notes (Optional)</label>
              <textarea
                className="erp-input"
                rows={2}
                value={confirmForm.notes}
                onChange={(e) =>
                  setConfirmForm({ ...confirmForm, notes: e.target.value })
                }
                placeholder="e.g., Excellent performance during internship"
                style={{ resize: "vertical", fontFamily: FONT }}
              />
            </div>
          </>
        )}
      </Modal>

      {/* PERMANENT DELETE MODAL */}
      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Permanently Delete Employee"
        footer={
          <>
            <button
              className="erp-btn erp-btn-outline"
              onClick={() => setDeleteTarget(null)}
              style={{ fontFamily: FONT }}
            >
              Cancel
            </button>
            <button
              className="erp-btn erp-btn-danger"
              onClick={handlePermanentDelete}
              disabled={deleting}
              style={{
                fontFamily: FONT,
                background: "#991b1b",
                borderColor: "#991b1b",
              }}
            >
              <XCircle size={14} />
              {deleting ? "Deleting..." : "Permanently Delete"}
            </button>
          </>
        }
      >
        {deleteTarget && (
          <>
            <div
              style={{
                background: "#7f1d1d",
                border: "2px solid #dc2626",
                color: "white",
                padding: 14,
                borderRadius: 10,
                marginBottom: 16,
                display: "flex",
                gap: 10,
                fontFamily: FONT,
              }}
            >
              <AlertTriangle
                size={22}
                style={{ flexShrink: 0, marginTop: 2, color: "#fca5a5" }}
              />
              <div style={{ fontSize: 13, lineHeight: 1.6 }}>
                <strong style={{ fontSize: 14 }}>
                  ⚠️ DANGER • PERMANENT DELETE
                </strong>
                <br />
                This action will <strong>permanently delete</strong> the
                employee AND <strong>all associated data</strong> (attendance,
                leaves, payroll, documents). <br />
                <strong
                  style={{ color: "#fca5a5", display: "block", marginTop: 6 }}
                >
                  This CANNOT be undone!
                </strong>
              </div>
            </div>

            <div className="mb-3">
              <label className="erp-label">Employee to be deleted</label>
              <div
                style={{
                  padding: "10px 14px",
                  background: "#fef2f2",
                  borderRadius: 8,
                  fontSize: 14,
                  fontWeight: 700,
                  fontFamily: FONT,
                  color: "#991b1b",
                  border: "1px solid #fecaca",
                }}
              >
                {deleteTarget.first_name} {deleteTarget.last_name} (
                {deleteTarget.employee_code})
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    marginTop: 3,
                    color: "#7f1d1d",
                  }}
                >
                  {deleteTarget.email || "—"}
                </div>
              </div>
            </div>

            <div
              style={{
                padding: 12,
                background: "#fef3c7",
                border: "1px solid #fde68a",
                borderRadius: 8,
                fontSize: 12.5,
                color: "#92400e",
                fontFamily: FONT,
                lineHeight: 1.55,
              }}
            >
              💡 <strong>Tip:</strong> If you just want to deactivate this
              employee, use <strong>"Edit → End Date"</strong> instead. Data
              will be preserved. Only use <strong>Permanent Delete</strong>{" "}
              for testing/cleanup purposes.
            </div>
          </>
        )}
      </Modal>

      {/* Edit Last Working Day Modal */}
      <Modal
        open={!!editLastDayTarget}
        onClose={() => setEditLastDayTarget(null)}
        title="Edit Last Working Day"
        footer={
          <>
            <button
              className="erp-btn erp-btn-outline"
              onClick={() => setEditLastDayTarget(null)}
              style={{ fontFamily: FONT }}
            >
              Cancel
            </button>
            <button
              className="erp-btn erp-btn-primary"
              onClick={submitEditLastDay}
              disabled={editLastDaySaving}
              style={{ fontFamily: FONT }}
            >
              <Save size={14} />
              {editLastDaySaving ? "Saving..." : "Save Changes"}
            </button>
          </>
        }
      >
        {editLastDayTarget && (
          <>
            <div
              style={{
                padding: 12,
                background: "#ede9fe",
                border: "1px solid #c4b5fd",
                borderRadius: 8,
                marginBottom: 16,
                fontFamily: FONT,
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 14,
                  color: "#5b21b6",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Calendar size={16} />
                {editLastDayTarget.first_name} {editLastDayTarget.last_name}
              </div>
              <div style={{ fontSize: 12, color: "#7c3aed", marginTop: 3 }}>
                {editLastDayTarget.employee_code}
              </div>
            </div>

            <div className="mb-3">
              <label className="erp-label">New Last Working Day *</label>
              <input
                type="date"
                className="erp-input"
                value={editLastDay}
                onChange={(e) => setEditLastDay(e.target.value)}
                min={today}
                style={{ fontFamily: FONT }}
                autoFocus
              />
            </div>

            <div className="mb-3">
              <label className="erp-label">Reason (Optional)</label>
              <textarea
                className="erp-input"
                rows={3}
                placeholder="e.g., Extended for project handover..."
                value={editLastDayReason}
                onChange={(e) => setEditLastDayReason(e.target.value)}
                style={{ resize: "vertical", fontFamily: FONT }}
              />
            </div>
          </>
        )}
      </Modal>

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </Layout>
  );
};

export default Employees;