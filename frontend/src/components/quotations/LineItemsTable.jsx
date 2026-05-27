"use client";

import { useMemo } from "react";

const TAX_OPTIONS = [
  { code: "non_taxable", label: "Non-Taxable", short: "Non-Taxable", help: "Out of Scope", pct: 0 },
  { code: "non_gst_supply", label: "Non-GST Supply", short: "Non-GST", help: "Outside GST", pct: 0 },
  { code: "gst_0", label: "GST0 [0%]", short: "GST0", help: "Tax Group", pct: 0 },
  { code: "gst_5", label: "GST5 [5%]", short: "GST5", help: "Tax Group", pct: 5 },
  { code: "gst_12", label: "GST12 [12%]", short: "GST12", help: "Tax Group", pct: 12 },
  { code: "gst_18", label: "GST18 [18%]", short: "GST18", help: "Tax Group", pct: 18 },
  { code: "gst_28", label: "GST28 [28%]", short: "GST28", help: "Tax Group", pct: 28 }
];

function money(v) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(v || 0));
}

function resolveTax(row) {
  const code = row.tax_code || "gst_18";
  return TAX_OPTIONS.find((item) => item.code === code) ?? TAX_OPTIONS[5];
}

function taxableAmount(row) {
  return Number(row.quantity || 0) * Number(row.unit_price || 0);
}

function taxAmount(row) {
  const tax = resolveTax(row);
  return taxableAmount(row) * (Number(tax.pct) / 100);
}

function rowAmount(row) {
  return taxableAmount(row) + taxAmount(row);
}

export function LineItemsTable({ rows, setRows, discountPct = 0, shippingCharges = 0, adjustmentAmount = 0, tdsAmount = 0, tcsAmount = 0, onSummaryChange }) {
  const totals = useMemo(() => {
    const taxable = rows.reduce((sum, row) => sum + taxableAmount(row), 0);
    const tax = rows.reduce((sum, row) => sum + taxAmount(row), 0);
    const discount = taxable * (Number(discountPct || 0) / 100);
    const shipping = Number(shippingCharges || 0);
    const adjustment = Number(adjustmentAmount || 0);
    const tds = Number(tdsAmount || 0);
    const tcs = Number(tcsAmount || 0);
    return {
      taxable,
      discount,
      tax,
      shipping,
      adjustment,
      tds,
      tcs,
      total: taxable - discount + tax + shipping + adjustment + tcs - tds
    };
  }, [adjustmentAmount, discountPct, rows, shippingCharges, tcsAmount, tdsAmount]);
  const showPartColumn = useMemo(() => rows.some((row) => String(row.part_number || "").trim()), [rows]);

  const patch = (idx, key, value) => setRows((prev) => prev.map((row, i) => (i === idx ? { ...row, [key]: value } : row)));
  const readOnlySummary = typeof onSummaryChange !== "function";

  function updateSummary(key, value) {
    if (typeof onSummaryChange === "function") onSummaryChange(key, value);
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <table className="min-w-[1100px] w-full border-collapse text-sm">
          <colgroup>
            <col className="w-[56px]" />
            {showPartColumn ? <col className="w-[190px]" /> : null}
            <col className="w-[420px]" />
            <col className="w-[100px]" />
            <col className="w-[110px]" />
            <col className="w-[140px]" />
            <col className="w-[140px]" />
            <col className="w-[130px]" />
            <col className="w-[170px]" />
            <col className="w-[88px]" />
          </colgroup>
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--background)] text-left text-[11px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              <th className="px-4 py-3 font-medium">#</th>
              {showPartColumn ? <th className="px-4 py-3 font-medium">Part</th> : null}
              <th className="px-4 py-3 font-medium">Description</th>
              <th className="px-4 py-3 font-medium">Qty</th>
              <th className="px-4 py-3 font-medium">Unit</th>
              <th className="px-4 py-3 font-medium">Rate</th>
              <th className="px-4 py-3 font-medium">Tax</th>
              <th className="px-4 py-3 font-medium">HSN</th>
              <th className="px-4 py-3 font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx} className="align-top border-t border-[var(--border)] bg-[var(--surface)]">
                <td className="px-4 py-4 align-top font-medium text-[var(--text-secondary)]">{idx + 1}</td>
                {showPartColumn ? (
                  <td className="px-4 py-4 align-top">
                    <input className="input-ui h-11 w-full rounded-lg px-3 text-sm" value={row.part_number || ""} onChange={(e) => patch(idx, "part_number", e.target.value)} />
                  </td>
                ) : null}
                <td className="px-4 py-4 align-top">
                  <textarea
                    className="input-ui min-h-[88px] w-full rounded-xl px-3 py-3 text-sm leading-6"
                    value={row.description || ""}
                    onChange={(e) => patch(idx, "description", e.target.value)}
                  />
                </td>
                <td className="px-4 py-4 align-top">
                  <input className="input-ui h-11 w-full rounded-lg px-3 text-sm" type="number" min="0.001" value={row.quantity || ""} onChange={(e) => patch(idx, "quantity", e.target.value)} />
                </td>
                <td className="px-4 py-4 align-top">
                  <input className="input-ui h-11 w-full rounded-lg px-3 text-sm" value={row.unit || ""} onChange={(e) => patch(idx, "unit", e.target.value)} />
                </td>
                <td className="px-4 py-4 align-top">
                  <input className="input-ui h-11 w-full rounded-lg px-3 text-sm" type="number" min="0.01" value={row.unit_price || ""} onChange={(e) => patch(idx, "unit_price", e.target.value)} />
                </td>
                <td className="px-4 py-4 align-top">
                  <select
                    className="input-ui h-11 w-full rounded-lg px-3 text-sm"
                    value={row.tax_code || "gst_18"}
                    onChange={(e) => patch(idx, "tax_code", e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Tab" && !e.shiftKey && idx === rows.length - 1) {
                        setRows((prev) => [...prev, { description: "", quantity: 1, unit_price: 0, tax_code: row.tax_code || "gst_18" }]);
                      }
                    }}
                  >
                    {TAX_OPTIONS.map((option) => (
                      <option key={option.code} value={option.code} title={`${option.label} - ${option.help}`}>
                        {option.short}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-4 align-top">
                  <input className="input-ui h-11 w-full rounded-lg px-3 text-sm" value={row.hsn_code || ""} onChange={(e) => patch(idx, "hsn_code", e.target.value)} />
                </td>
                <td className="px-4 py-4 align-top">
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-right">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">Line Total</p>
                    <p className="mt-1 text-base font-semibold text-[var(--text-strong)]">{money(rowAmount(row))}</p>
                  </div>
                </td>
                <td className="px-4 py-4 align-top">
                  <button className="btn-secondary h-11 w-full rounded-lg px-3 text-sm disabled:opacity-50" disabled={rows.length === 1} onClick={() => setRows((prev) => prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel sticky bottom-0 p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Commercial Summary</p>
            <p className="text-xs text-[var(--text-secondary)]">Apply transaction-level charges and deductions below the item table.</p>
          </div>
          <div className="rounded-full bg-[var(--background)] px-3 py-1 text-xs text-[var(--text-secondary)]">
            Total taxable amount: {money(totals.taxable)}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_320px]">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <label className="rounded-md border border-[var(--border)] bg-[var(--background)] p-3">
              <span className="mb-1 block text-xs text-[var(--text-secondary)]">Discount (%)</span>
              <input
                className="input-ui w-full px-3 py-2 text-sm"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={discountPct}
                readOnly={readOnlySummary}
                onChange={(e) => updateSummary("discount_pct", e.target.value)}
              />
            </label>
            <label className="rounded-md border border-[var(--border)] bg-[var(--background)] p-3">
              <span className="mb-1 block text-xs text-[var(--text-secondary)]">Shipping / Freight</span>
              <input
                className="input-ui w-full px-3 py-2 text-sm"
                type="number"
                step="0.01"
                value={shippingCharges}
                readOnly={readOnlySummary}
                onChange={(e) => updateSummary("shipping_charges", e.target.value)}
              />
            </label>
            <label className="rounded-md border border-[var(--border)] bg-[var(--background)] p-3">
              <span className="mb-1 block text-xs text-[var(--text-secondary)]">Adjustment</span>
              <input
                className="input-ui w-full px-3 py-2 text-sm"
                type="number"
                step="0.01"
                value={adjustmentAmount}
                readOnly={readOnlySummary}
                onChange={(e) => updateSummary("adjustment_amount", e.target.value)}
              />
            </label>
            <label className="rounded-md border border-[var(--border)] bg-[var(--background)] p-3">
              <span className="mb-1 block text-xs text-[var(--text-secondary)]">TDS</span>
              <input
                className="input-ui w-full px-3 py-2 text-sm"
                type="number"
                min="0"
                step="0.01"
                value={tdsAmount}
                readOnly={readOnlySummary}
                onChange={(e) => updateSummary("tds_amount", e.target.value)}
              />
            </label>
            <label className="rounded-md border border-[var(--border)] bg-[var(--background)] p-3">
              <span className="mb-1 block text-xs text-[var(--text-secondary)]">TCS</span>
              <input
                className="input-ui w-full px-3 py-2 text-sm"
                type="number"
                min="0"
                step="0.01"
                value={tcsAmount}
                readOnly={readOnlySummary}
                onChange={(e) => updateSummary("tcs_amount", e.target.value)}
              />
            </label>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4 text-sm">
            <div className="flex items-center justify-between py-1.5">
              <span className="text-[var(--text-secondary)]">Sub Total</span>
              <span>{money(totals.taxable)}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-[var(--text-secondary)]">Discount</span>
              <span>- {money(totals.discount)}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-[var(--text-secondary)]">Tax</span>
              <span>{money(totals.tax)}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-[var(--text-secondary)]">Shipping / Freight</span>
              <span>{money(totals.shipping)}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-[var(--text-secondary)]">Adjustment</span>
              <span>{money(totals.adjustment)}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-[var(--text-secondary)]">TDS</span>
              <span>- {money(totals.tds)}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-[var(--text-secondary)]">TCS</span>
              <span>{money(totals.tcs)}</span>
            </div>
            <div className="mt-2 border-t border-[var(--border)] pt-3">
              <div className="flex items-center justify-between text-base font-semibold">
                <span>Total</span>
                <span>{money(totals.total)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
