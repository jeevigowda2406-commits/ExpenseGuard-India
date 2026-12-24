/* ExpenseGuard engine: runs the exported One-Class SVM in the browser. No screen code here. */
(function (root) {
  "use strict";
  const FINANCIAL = ["bank", "insurer", "nbfc"];
  const UNITS = ["rupees", "thousand", "lakh", "million", "crore"];
  const ORDER = { High: 0, Elevated: 1, Routine: 2, "Not scored": 3 };
  const has = v => v !== null && v !== undefined && Number.isFinite(v);
  const divide = (a, b) => (has(a) && has(b) && b > 0 ? a / b : null);

  function fmt(v) {
    if (!has(v)) return "not available";
    return Math.abs(v) >= 0.1 || v === 0
      ? v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : v.toFixed(4);
  }

  function create(D) {
    const F = D.features, M = D.model, R = D.ranges;

    // Fill gaps, scale, PCA, scale again, then One-Class SVM. Higher = more unusual.
    function rawScore(x) {
      const z = x.map((v, i) => ((has(v) ? v : M.fill[i]) - M.mean[i]) / M.scale[i] - M.pcaMean[i]);
      const p = M.pca.map((c, k) => (c.reduce((s, w, i) => s + w * z[i], 0) - M.centre[k]) / M.robust[k]);
      let total = 0;
      for (let j = 0; j < M.vectors.length; j++) {
        let d = 0;
        for (let k = 0; k < p.length; k++) d += (p[k] - M.vectors[j][k]) ** 2;
        total += M.weights[j] * Math.exp(-M.gamma * d);
      }
      return -total;
    }

    // Share of past statements that were less unusual, 0 to 100.
    function percentile(s) {
      let a = 0, b = D.pastScores.length;
      while (a < b) { const m = (a + b) >> 1; if (D.pastScores[m] < s - 1e-9) a = m + 1; else b = m; }
      return (a / D.pastScores.length) * 100;
    }

    /* statements: {symbol, year, sector, amounts:{...}, sameUnit} */
    function screen(statements) {
      const sorted = [...statements].sort((a, b) => (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : a.year - b.year));
      const out = sorted.map((st, i) => {
        const a = st.amounts, prev = sorted[i - 1];
        const ratios = {
          net_profit_margin: divide(a.profit_for_year, a.revenue_from_operations),
          cfo_to_profit: st.sameUnit ? divide(a.cfo, a.profit_for_year) : null,
          expense_to_income: divide(a.total_expenses, a.total_income),
          cash_to_assets: divide(a.cash_and_equivalents, a.total_assets),
        };
        const follows = prev && prev.symbol === st.symbol && st.year - prev.year === 1;
        const change = c => (follows && has(a[c]) && has(prev.amounts[c]) ? divide(a[c] - prev.amounts[c], prev.amounts[c]) : null);
        const x = F.map(f => ratios[f]);
        const raw = rawScore(x);
        const scored = x.some(has);
        const far = x.filter((v, k) => has(v) && Math.abs(v - R.median[k]) / R.spread[k] >= 3).length;
        const priority = !scored ? "Not scored" : raw < D.threshold - 1e-9 ? "Routine" : far >= 2 ? "High" : "Elevated";
        // How much the score falls when one ratio is set back to normal.
        const effects = F.map((f, k) => ({ f, k, effect: raw - rawScore(x.map((v, m) => (m === k ? R.median[k] : v))) }));
        const selected = priority === "High" || priority === "Elevated";
        const main = effects.reduce((best, e) => (e.effect > best.effect ? e : best));
        return { ...st, ratios, revenueChange: change("revenue_from_operations"), profitChange: change("profit_for_year"),
          raw, score: scored ? percentile(raw) : null, priority, selected, effects, mainReason: selected ? D.labels[main.f] : "" };
      });
      return out.sort((a, b) => ORDER[a.priority] - ORDER[b.priority] || b.raw - a.raw);
    }

    function explain(r) {
      const reasons = [], checks = [], cautions = [];
      const outside = (v, k) => v < R.low[k] || v > R.high[k];
      [...r.effects].sort((a, b) => b.effect - a.effect).forEach(({ f, k, effect }, i) => {
        const v = r.ratios[f];
        if (!has(v) || effect <= 0 || (!outside(v, k) && i > 0)) return;
        const side = v > R.median[k] ? "high" : "low";
        reasons.push(`${D.labels[f]} is ${fmt(v)}: ` + (outside(v, k)
          ? `unusually ${side}; most companies are between ${fmt(R.low[k])} and ${fmt(R.high[k])}.`
          : `within the usual range, but unusual together with the other ratios (typical value ${fmt(R.median[k])}).`));
        checks.push(D.checks[`${f}|${side}`]);
      });
      const margin = r.ratios.net_profit_margin, cash = r.ratios.cfo_to_profit, c = F.indexOf("cfo_to_profit");
      if (has(margin) && Math.abs(margin) < 0.02 && has(cash) && outside(cash, c))
        cautions.push("Profit is close to zero, which inflates cash flow to profit. This alone can cause a flag.");
      const gone = F.filter(f => !has(r.ratios[f])).map(f => D.labels[f]);
      if (gone.length) {
        cautions.push(`Not available and treated as normal: ${gone.join(", ")}.`);
        checks.push("Obtain the missing figures from the annual report before concluding.");
      }
      if (FINANCIAL.includes(r.sector)) cautions.push(`This is a financial company (${r.sector}). Its ratios normally differ from other companies.`);
      return { reasons, checks, cautions };
    }

    const project = () => D.rows.map(r => ({
      symbol: r[0], year: r[1], sector: r[2],
      amounts: Object.fromEntries(D.amounts.map((c, i) => [c, r[3 + i]])), sameUnit: r[3 + D.amounts.length] === 1,
    }));

    return { screen, explain, project };
  }

  function parseCsv(text) {
    const rows = []; let row = [], cell = "", quoted = false;
    text = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false; else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); cell = ""; if (row.some(v => v.trim())) rows.push(row); row = [];
      } else cell += c;
    }
    row.push(cell); if (row.some(v => v.trim())) rows.push(row);
    return rows;
  }

  function toNumber(v) {
    let s = String(v ?? "").trim().replace(/[,₹\s]/g, "");
    if (/^\(.+\)$/.test(s)) s = "-" + s.slice(1, -1);
    return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : null;
  }

  /* Turns an auditor's CSV into statements, or throws an Error with a readable message. */
  function readUpload(text, amounts) {
    const rows = parseCsv(text);
    if (!rows.length) throw new Error("This file is empty. Upload a CSV with one company statement per row.");
    const head = rows[0].map(h => h.trim().toLowerCase().replace(/\s+/g, "_"));
    const lacking = ["symbol", "fy_end_year", ...amounts].filter(c => !head.includes(c));
    if (lacking.length) throw new Error(`Missing columns: ${lacking.join(", ")}. Download the template to see the format.`);
    const at = (r, c, fallback) => { const i = head.indexOf(c); return i < 0 ? fallback : (r[i] ?? "").trim(); };
    const kept = new Map();
    for (const r of rows.slice(1)) {
      const symbol = at(r, "symbol").toUpperCase(), year = toNumber(at(r, "fy_end_year"));
      if (!symbol || !Number.isInteger(year) || year < 1990 || year > 2100) continue;
      if (at(r, "basis", "standalone").toLowerCase() !== "standalone" || at(r, "period_type", "fiscal").toLowerCase() !== "fiscal" || at(r, "qc_flags", "")) continue;
      const pl = at(r, "declared_unit_pl", "crore").toLowerCase(), cf = at(r, "declared_unit_cf", "crore").toLowerCase();
      kept.set(symbol + "|" + year, { symbol, year, sector: at(r, "sector_format", "nonfinancial").toLowerCase(),
        amounts: Object.fromEntries(amounts.map(c => [c, toNumber(at(r, c))])), sameUnit: UNITS.includes(pl) && pl === cf });
    }
    return { rowsRead: rows.length - 1, statements: [...kept.values()] };
  }

  root.ExpenseGuardEngine = { create, readUpload, fmt, has };
})(typeof window !== "undefined" ? window : globalThis);
