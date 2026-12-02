import { getFullFileUrl } from '../../utils/apiUrl';
import { Banknote } from "lucide-react";

const FONT = "'Calibri', 'Segoe UI', -apple-system, sans-serif";

const formatCurrency = (n) => {
  if (n == null || isNaN(n)) return "0";
  return Number(n).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
};

const formatDate = (iso) => {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return iso;
  }
};

const getLogoUrl = (company) => {
  if (!company) return "";
  if (company.company_logo_data) {
    const mime = company.company_logo_mime || "image/png";
    return company.company_logo_data.startsWith("data:")
      ? company.company_logo_data
      : `data:${mime};base64,${company.company_logo_data}`;
  }
  const raw = getFullFileUrl(company.company_logo_url);
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("data:")) {
    return raw;
  }
  const base = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");
  return `${base}${raw.startsWith("/") ? "" : "/"}${raw}`;
};

const PayslipPreview = ({ payslip, company, innerRef }) => {
  if (!payslip || !company) return null;

  const e = payslip.earnings || {};
  const d = payslip.deductions || {};
  const app = payslip.applicable || {};

  const total = payslip.gross_earnings || 0;
  const basicPct = total ? Math.round((e.basic / total) * 100) : 0;
  const hraPct = total ? Math.round((e.hra / total) * 100) : 0;
  const specialPct = total ? Math.round((e.special_allowance / total) * 100) : 0;

  const logoUrl = getLogoUrl(company);
  const hasLogo = !!logoUrl;

  const insurance = d.insurance || 0;
  const annualInsurance = d.annual_insurance || 0;

  const deductionRows = [
    ["Employee PF", formatCurrency(d.pf)],
    ["Employee ESI", formatCurrency(d.esi)],
    ["Professional Tax", formatCurrency(d.pt)],
    ["TDS", formatCurrency(d.tds)],
    ["Loss of Pay (LOP)", formatCurrency(d.lop)],
    ["Other Deduction", formatCurrency(d.other)],
  ];

  if (insurance > 0) {
    deductionRows.push([
      annualInsurance > 0
        ? `Insurance (₹${formatCurrency(annualInsurance)}/year)`
        : "Insurance",
      formatCurrency(insurance),
    ]);
  }

  while (deductionRows.length < 6) {
    deductionRows.push(["", ""]);
  }

  return (
    <div
      ref={innerRef}
      data-payslip-sheet="true"
      className="ps-sheet"
      style={{
        background: "white",
        padding: "24px 30px",
        fontFamily: FONT,
        color: "#0f172a",
        maxWidth: 780,
        margin: "0 auto",
        borderRadius: 4,
      }}
    >
      <style>{`
        .ps-sheet, .ps-sheet * {
          box-sizing: border-box;
        }
        .ps-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding-bottom: 14px;
          margin-bottom: 14px;
          border-bottom: 2px solid #1e40af;
        }
        .ps-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
        }
        .ps-company-name {
          font-weight: 800;
          color: #1e3a8a;
          letter-spacing: -0.5px;
          line-height: 1.15;
          white-space: nowrap;
        }
        .ps-slip-meta {
          text-align: right;
          flex-shrink: 0;
        }
        .ps-emp-grid {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 6px;
          padding: 12px 16px;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px 28px;
          margin-bottom: 14px;
        }
        .ps-two-col {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 14px;
          margin-bottom: 14px;
        }
        .ps-breakup-grid {
          display: grid;
          grid-template-columns: 1.2fr 1fr;
          gap: 18px;
          margin-bottom: 14px;
        }
        .ps-net-box {
          background: #f0f9ff;
          border: 1px solid #bae6fd;
          border-radius: 8px;
          padding: 12px 18px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 14px;
          flex-wrap: wrap;
          gap: 12px;
        }
        .ps-net-words {
          text-align: right;
        }
        .ps-net-words-text {
          font-size: 12px;
          color: #0f172a;
          font-weight: 600;
          max-width: 280px;
        }
        .ps-footer {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          padding-top: 10px;
          border-top: 1px solid #e2e8f0;
          margin-bottom: 8px;
          gap: 14px;
        }
        .ps-sign {
          text-align: center;
          min-width: 170px;
        }
        .ps-detail-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 8px;
          font-size: 12px;
        }
        .ps-detail-val {
          color: #0f172a;
          font-weight: 600;
          text-align: right;
          word-break: break-word;
        }

        @media (max-width: 640px) {
          .ps-sheet {
            padding: 16px 14px !important;
          }
          .ps-header {
            flex-direction: column;
            align-items: flex-start;
            gap: 12px;
            padding-bottom: 14px;
            margin-bottom: 14px;
          }
          .ps-brand {
            width: 100%;
            gap: 10px;
          }
          .ps-company-name {
            white-space: normal !important;
            word-break: break-word;
            font-size: 16px !important;
          }
          .ps-slip-meta {
            width: 100%;
            text-align: left;
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 8px;
            flex-wrap: wrap;
            padding-top: 8px;
            border-top: 1px dashed #cbd5e1;
          }
          .ps-slip-title {
            font-size: 15px !important;
          }
          .ps-slip-period {
            font-size: 11px !important;
            letter-spacing: 1px !important;
            margin-top: 0 !important;
          }
          .ps-emp-grid {
            grid-template-columns: 1fr;
            gap: 8px;
            padding: 12px 14px;
          }
          .ps-two-col {
            grid-template-columns: 1fr;
            gap: 14px;
          }
          .ps-breakup-grid {
            grid-template-columns: 1fr;
            gap: 16px;
          }
          .ps-net-box {
            padding: 14px;
            gap: 10px;
          }
          .ps-net-amount {
            font-size: 22px !important;
          }
          .ps-net-words {
            width: 100%;
            text-align: left;
            padding-top: 8px;
            border-top: 1px dashed #bae6fd;
          }
          .ps-net-words-text {
            max-width: 100%;
          }
          .ps-footer {
            flex-direction: column;
            align-items: stretch;
            gap: 16px;
          }
          .ps-sign {
            min-width: 0;
            width: 100%;
            text-align: left;
          }
        }

        @page {
          size: A4 portrait;
          margin: 6mm;
        }

        @media print {
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .ps-sheet {
            width: 100% !important;
            max-width: 100% !important;
            padding: 8px 12px !important;
            margin: 0 !important;
            zoom: 0.78;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .ps-header {
            padding-bottom: 8px !important;
            margin-bottom: 8px !important;
          }
          .ps-emp-grid {
            padding: 8px 12px !important;
            gap: 5px 20px !important;
            margin-bottom: 10px !important;
          }
          .ps-two-col {
            gap: 10px !important;
            margin-bottom: 10px !important;
          }
          .ps-net-box {
            padding: 8px 14px !important;
            margin-bottom: 10px !important;
          }
          .ps-breakup-grid {
            gap: 12px !important;
            margin-bottom: 10px !important;
          }
          .ps-remarks-box {
            padding: 7px 10px !important;
            margin-bottom: 8px !important;
          }
          .ps-footer {
            padding-top: 8px !important;
            margin-bottom: 6px !important;
          }
          .ps-table-row {
            min-height: 20px !important;
            padding: 3px 10px !important;
          }
        }
      `}</style>

      {/* HEADER */}
      <div className="ps-header">
        <div className="ps-brand">
          {hasLogo && (
            <div
              style={{
                width: 60,
                height: 60,
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <img
                src={logoUrl}
                alt="logo"
                crossOrigin="anonymous"
                onError={(ev) => {
                  ev.currentTarget.parentElement.style.display = "none";
                }}
                style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
              />
            </div>
          )}
          <div style={{ minWidth: 0 }}>
            <div
              className="ps-company-name"
              style={{
                fontSize: hasLogo ? 18 : 22,
              }}
            >
              {company.company_name || "Company Name"}
            </div>
            {company.company_tagline && (
              <div
                style={{
                  fontSize: 11,
                  color: "#3b82f6",
                  fontWeight: 600,
                  letterSpacing: 0.3,
                  marginTop: 2,
                }}
              >
                {company.company_tagline}
              </div>
            )}
          </div>
        </div>

        <div className="ps-slip-meta">
          <div
            className="ps-slip-title"
            style={{
              fontSize: 20,
              fontWeight: 800,
              color: "#1e3a8a",
              letterSpacing: 0.6,
              lineHeight: 1,
            }}
          >
            SALARY SLIP
          </div>
          <div
            className="ps-slip-period"
            style={{
              fontSize: 12,
              color: "#1e40af",
              fontWeight: 700,
              letterSpacing: 1.8,
              marginTop: 4,
            }}
          >
            {payslip.pay_period?.toUpperCase()}
          </div>
        </div>
      </div>

      {company.company_address && (
        <div
          style={{
            fontSize: 10.5,
            color: "#64748b",
            lineHeight: 1.4,
            marginBottom: 12,
            paddingBottom: 8,
            borderBottom: "1px solid #f1f5f9",
            whiteSpace: "pre-line",
            wordBreak: "break-word",
          }}
        >
          {company.company_address}
        </div>
      )}

      {/* EMPLOYEE DETAILS */}
      <SectionHeader title="Employee Details" />

      <div className="ps-emp-grid">
        <DetailRow label="Employee Name" value={payslip.employee_name} />
        <DetailRow label="Pay Period" value={payslip.pay_period} />
        <DetailRow label="Employee ID" value={payslip.employee_code} />
        <DetailRow label="Paid Days" value={payslip.paid_days} />
        <DetailRow label="Designation" value={payslip.designation_title || "—"} />
        <DetailRow label="LOP Days" value={payslip.lop_days} />
        <DetailRow label="Department" value={payslip.department_name || "—"} />
        <DetailRow label="Payment Date" value={formatDate(payslip.payment_date)} />
        <DetailRow label="Date of Joining" value={formatDate(payslip.date_of_joining)} />
        <DetailRow label="Payment Mode" value={payslip.payment_mode} />
      </div>

      {/* EARNINGS + DEDUCTIONS */}
      <div className="ps-two-col">
        <div>
          <SectionHeader title="Earnings" />
          <Table
            rows={[
              ["Basic Salary", formatCurrency(e.basic)],
              ["HRA", formatCurrency(e.hra)],
              ["Special Allowance", formatCurrency(e.special_allowance)],
              ["", ""],
              ["", ""],
              ["", ""],
            ]}
            totalLabel="Gross Earnings"
            totalValue={formatCurrency(payslip.gross_earnings)}
          />
        </div>

        <div>
          <SectionHeader title="Deductions" />
          <Table
            rows={deductionRows}
            totalLabel="Total Deductions"
            totalValue={formatCurrency(payslip.total_deductions)}
          />
        </div>
      </div>

      {/* NET SALARY */}
      <div className="ps-net-box">
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: "#1e40af",
              color: "white",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Banknote size={20} strokeWidth={2} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 10.5,
                color: "#1e40af",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: 0.8,
                marginBottom: 2,
              }}
            >
              Net Salary
            </div>
            <div
              className="ps-net-amount"
              style={{
                fontSize: 24,
                fontWeight: 800,
                color: "#1e40af",
                letterSpacing: "-0.8px",
                lineHeight: 1,
                wordBreak: "break-word",
              }}
            >
              ₹ {formatCurrency(payslip.net_salary)}
            </div>
          </div>
        </div>

        <div className="ps-net-words">
          <div
            style={{
              fontSize: 10.5,
              color: "#64748b",
              fontWeight: 600,
              marginBottom: 2,
            }}
          >
            Amount in Words
          </div>
          <div className="ps-net-words-text">
            {payslip.net_salary_words}
          </div>
        </div>
      </div>

      {/* SALARY BREAKUP + INFO */}
      <div className="ps-breakup-grid">
        <div>
          <SectionHeader title="Salary Breakup" light />
          <div style={{ fontSize: 11.5, color: "#0f172a", lineHeight: 1.8 }}>
            <BreakupRow
              label="Basic Salary"
              value={`₹ ${formatCurrency(e.basic)}`}
              pct={basicPct}
            />
            <BreakupRow
              label="HRA"
              value={`₹ ${formatCurrency(e.hra)}`}
              pct={hraPct}
            />
            <BreakupRow
              label="Special Allowance"
              value={`₹ ${formatCurrency(e.special_allowance)}`}
              pct={specialPct}
            />
            <div
              style={{
                borderTop: "1px solid #cbd5e1",
                marginTop: 6,
                paddingTop: 6,
              }}
            >
              <BreakupRow
                label="Total"
                value={`₹ ${formatCurrency(total)}`}
                pct={100}
                bold
              />
            </div>
          </div>
        </div>

        <div>
          <SectionHeader title="Additional Information" light />
          <div style={{ fontSize: 11.5, color: "#0f172a", lineHeight: 1.8 }}>
            <ApplicableRow label="PF Applicable" value={app.pf} />
            <ApplicableRow label="ESI Applicable" value={app.esi} />
            <ApplicableRow label="Professional Tax Applicable" value={app.pt} />
            <ApplicableRow label="TDS Applicable" value={app.tds} />
          </div>
        </div>
      </div>

      {/* REMARKS */}
      <div
        className="ps-remarks-box"
        style={{
          background: "#f8fafc",
          border: "1px solid #e2e8f0",
          borderRadius: 6,
          padding: "10px 14px",
          marginBottom: 14,
        }}
      >
        <div
          style={{
            fontSize: 10.5,
            color: "#1e40af",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: 0.8,
            marginBottom: 3,
          }}
        >
          Remarks
        </div>
        <div style={{ fontSize: 11, color: "#334155", lineHeight: 1.45 }}>
          {payslip.remarks ||
            "This payslip is generated based on the payroll records of the company for the stated salary period."}
        </div>
      </div>

      {/* FOOTER */}
      <div className="ps-footer">
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 3,
            }}
          >
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 6,
                background: "#1e40af",
                color: "white",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11m16-11v11M8 14v3m4-3v3m4-3v3" />
              </svg>
            </div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "#1e40af",
                textTransform: "uppercase",
                letterSpacing: 0.6,
              }}
            >
              Payment Details
            </div>
          </div>
          <div style={{ fontSize: 11.5, color: "#334155", marginLeft: 36 }}>
            {payslip.payment_mode}
          </div>
        </div>

        <div className="ps-sign">
          <div
            style={{
              fontFamily: "'Brush Script MT', cursive",
              fontSize: 24,
              color: "#1e3a8a",
              marginBottom: 2,
              lineHeight: 1,
            }}
          >
            {company.signatory_name?.split(" ")[0] || "Sign"}
          </div>
          <div
            style={{
              borderTop: "1.5px solid #1e3a8a",
              paddingTop: 4,
              fontSize: 10.5,
              fontWeight: 700,
              color: "#1e3a8a",
              letterSpacing: 0.3,
            }}
          >
            {company.signatory_title || "Authorized Signatory"}
          </div>
          <div
            style={{
              fontSize: 9.5,
              color: "#64748b",
              fontWeight: 500,
              marginTop: 1,
            }}
          >
            {company.company_name}
          </div>
        </div>
      </div>

      {company.company_footer && (
        <div
          style={{
            textAlign: "center",
            paddingTop: 10,
            borderTop: "1px solid #e2e8f0",
          }}
        >
          <div
            style={{
              fontSize: 9.5,
              color: "#64748b",
              fontWeight: 500,
              letterSpacing: 0.4,
            }}
          >
            {company.company_footer}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================
// Sub-components
// ============================================
const SectionHeader = ({ title, light }) => (
  <div
    style={{
      background: light ? "white" : "#1e40af",
      color: light ? "#1e40af" : "white",
      fontSize: light ? 11 : 12,
      fontWeight: 700,
      padding: light ? "0 0 5px 0" : "6px 12px",
      borderRadius: 4,
      letterSpacing: 0.3,
      marginBottom: 6,
      borderBottom: light ? "1.5px solid #cbd5e1" : "none",
    }}
  >
    {title}
  </div>
);

const DetailRow = ({ label, value }) => (
  <div className="ps-detail-row">
    <span style={{ color: "#64748b", fontWeight: 500, flexShrink: 0 }}>{label}</span>
    <span className="ps-detail-val">
      : {value || "—"}
    </span>
  </div>
);

const Table = ({ rows, totalLabel, totalValue }) => (
  <div
    style={{
      border: "1px solid #e2e8f0",
      borderRadius: 6,
      overflow: "hidden",
    }}
  >
    <div
      style={{
        background: "#1e40af",
        color: "white",
        display: "flex",
        justifyContent: "space-between",
        padding: "6px 12px",
        fontSize: 11,
        fontWeight: 700,
      }}
    >
      <span>Description</span>
      <span>Amount (₹)</span>
    </div>
    {rows.map((r, i) => {
      const isFine = r[2] === "fine";
      return (
        <div
          key={i}
          className="ps-table-row"
          style={{
            display: "flex",
            justifyContent: "space-between",
            padding: "5px 12px",
            fontSize: 11.5,
            borderBottom: "1px solid #f1f5f9",
            minHeight: 26,
            color: isFine ? "#dc2626" : "#334155",
            fontWeight: isFine ? 700 : 400,
            background: isFine ? "#fef2f2" : "transparent",
          }}
        >
          <span>
            {r[0]}
            {isFine && (
              <span
                style={{
                  fontSize: 10,
                  background: "#dc2626",
                  color: "white",
                  padding: "1px 6px",
                  borderRadius: 4,
                  marginLeft: 6,
                  fontWeight: 600,
                }}
              >
                FINE
              </span>
            )}
          </span>
          <span
            style={{
              fontVariantNumeric: "tabular-nums",
              fontWeight: isFine ? 700 : 500,
            }}
          >
            {r[1]}
          </span>
        </div>
      );
    })}
    <div
      style={{
        background: "#dbeafe",
        display: "flex",
        justifyContent: "space-between",
        padding: "6px 12px",
        fontSize: 12,
        fontWeight: 800,
        color: "#1e3a8a",
        borderTop: "1.5px solid #93c5fd",
      }}
    >
      <span>{totalLabel}</span>
      <span style={{ fontVariantNumeric: "tabular-nums" }}>
        ₹ {totalValue}
      </span>
    </div>
  </div>
);

const BreakupRow = ({ label, value, pct, bold }) => (
  <div
    style={{
      display: "flex",
      justifyContent: "space-between",
      fontWeight: bold ? 700 : 500,
      color: bold ? "#0f172a" : "#334155",
    }}
  >
    <span>{label}</span>
    <span style={{ display: "flex", gap: 16 }}>
      <span
        style={{
          minWidth: 66,
          textAlign: "right",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value}
      </span>
      <span style={{ minWidth: 42, textAlign: "right", color: "#64748b" }}>
        ({pct}%)
      </span>
    </span>
  </div>
);

const ApplicableRow = ({ label, value }) => (
  <div style={{ display: "flex", justifyContent: "space-between" }}>
    <span style={{ color: "#334155" }}>{label}</span>
    <span
      style={{
        color: value ? "#059669" : "#dc2626",
        fontWeight: 700,
      }}
    >
      : {value ? "Yes" : "No"}
    </span>
  </div>
);

export default PayslipPreview;