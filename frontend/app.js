/* ExpenseGuard screens. All scoring lives in engine.js; all model values live in data.js. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const D = window.EXPENSEGUARD, { create, readUpload, fmt, has } = window.ExpenseGuardEngine, planner = window.ExpenseGuardPlanner;
  if (!D) { $("source").textContent = "data.js is missing. Run ExpenseGuard_Model.ipynb and place the file in this folder."; return; }

  const engine = create(D);
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const whole = v => v.toLocaleString("en-IN");
  const money = v => (has(v) ? v.toLocaleString("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "–");
  const score = r => (has(r.score) ? r.score.toFixed(1) : "–");
  const ICON = { High: "▲", Elevated: "◆", Routine: "●", "Not scored": "○" };
  const badge = p => `<span class="p ${p}"><span aria-hidden="true">${ICON[p]}</span> ${p}</span>`;
  const key = r => r.symbol + "|" + r.year;
  const AMOUNTS = { revenue_from_operations: "Revenue", profit_for_year: "Profit for the year", total_income: "Total income", total_expenses: "Total expenses", cfo: "Operating cash flow", cash_and_equivalents: "Cash", total_assets: "Total assets" };

  const all = engine.screen(engine.project());
  const S = D.stats;
  const project = {
    name: `Project dataset, FY${D.reviewYear}`, own: false, history: all, rows: all.filter(r => r.year === D.reviewYear),
    note: `The team's file has ${whole(S.rawRows)} statements. ${whole(S.usable)} are standalone, full-year and unflagged: ${whole(S.trained)} past statements trained the model, and ${whole(S.usable - S.trained)} from FY${D.reviewYear} are reviewed here. Some bank amounts in the source file look mis-scaled. Ratios are not affected.`,
  };
  let view = project, shown = 50;

  /* ---------- charts ---------- */
  function lineChart(points, title, range, width) {
    const p = points.filter(d => has(d.v));
    if (p.length < 2) return "";
    const w = width, h = width > 500 ? 220 : 150, L = 52, B = 24, T = 12, last = w - 16;
    const values = p.map(d => d.v).concat(range || []);
    let a = Math.min(...values), b = Math.max(...values);
    const pad = (b - a) * 0.1 || 1; a -= pad; b += pad;
    const x0 = p[0].x, x1 = p[p.length - 1].x;
    const X = v => L + ((v - x0) / (x1 - x0)) * (last - L), Y = v => T + ((b - v) / (b - a)) * (h - T - B);
    const top = Math.max(...p.map(d => d.v)), bottom = Math.min(...p.map(d => d.v));
    const labels = Math.abs(Y(top) - Y(bottom)) > 14 ? [top, bottom] : [top];
    const band = range ? `<rect x="${L}" width="${last - L}" y="${Y(range[1])}" height="${Math.max(Y(range[0]) - Y(range[1]), 1)}" fill="var(--band)"/>` : "";
    return `<svg viewBox="0 0 ${w} ${h}" role="group" aria-label="${esc(title)} by year">${band}
      ${labels.map(v => `<line x1="${L}" x2="${last}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`).join("")}
      <polyline points="${p.map(d => X(d.x) + "," + Y(d.v)).join(" ")}" fill="none" stroke="var(--mark)" stroke-width="2" stroke-linejoin="round"/>
      ${p.map(d => { const out = range && (d.v < range[0] || d.v > range[1]); const t = `FY${d.x}: ${fmt(d.v)}${out ? ", outside the usual range" : ""}${d.n ? `, ${whole(d.n)} statements` : ""}`;
        return `<circle cx="${X(d.x)}" cy="${Y(d.v)}" r="4" fill="${out ? "var(--out)" : "var(--mark)"}" stroke="var(--bg)" stroke-width="2"/><circle class="dot" cx="${X(d.x)}" cy="${Y(d.v)}" r="12" fill="transparent" tabindex="0" role="img" aria-label="${t}" data-tip="${t}"/>`; }).join("")}
      <text x="${L}" y="${h - 4}">FY${x0}</text><text x="${last}" y="${h - 4}" text-anchor="end">FY${x1}</text></svg>`;
  }
  const showTip = e => {
    const t = e.target.closest && e.target.closest("[data-tip]"), tip = $("tip");
    if (!t) { tip.hidden = true; return; }
    const host = $("detail").open ? $("detail") : document.body;   // stay above an open detail panel
    if (tip.parentNode !== host) host.append(tip);
    tip.textContent = t.dataset.tip; tip.hidden = false;
    const r = t.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(r.left + r.width / 2 - tip.offsetWidth / 2, innerWidth - tip.offsetWidth - 8)) + "px";
    tip.style.top = Math.max(8, r.top - tip.offsetHeight - 4) + "px";
  };
  document.addEventListener("pointerover", showTip);
  document.addEventListener("focusin", showTip);

  /* ---------- ask: the generated screen ---------- */
  let spec = null, ui = null;
  function generate(question) {
    spec = planner.plan(question, { D, rows: view.rows, history: view.history, previous: spec });
    $("made-title").textContent = spec.title;
    $("reading").textContent = spec.reading ? `Read as: ${spec.reading}` : "";
    $("canvas").innerHTML = ui.render(spec);
    $("tip").hidden = true;
  }
  function ask(question) { $("question").value = question; generate(question); }

  /* ---------- review list ---------- */
  function filtered() {
    const q = $("search").value.trim().toUpperCase(), p = $("priority").value, why = $("reason").value;
    return view.rows.filter(r => (!q || r.symbol.includes(q)) && (!p || (p === "selected" ? r.selected : r.priority === p)) && (!why || r.mainReason === why));
  }
  function list() {
    const rows = filtered();
    $("count").textContent = rows.length ? `${whole(rows.length)} ${rows.length === 1 ? "statement" : "statements"}. Open a company to see why and what to check.`
      : "No statements match these filters. Try setting Priority to All.";
    $("list").innerHTML = rows.slice(0, shown).map(r => `<tr data-open="${esc(key(r))}"><td><button type="button">${esc(r.symbol)}</button></td><td>FY${r.year}</td><td>${badge(r.priority)}</td><td class="n">${score(r)}</td><td>${esc(r.mainReason || "–")}</td><td class="n">${money(r.amounts.revenue_from_operations)}</td><td class="n">${money(r.amounts.profit_for_year)}</td></tr>`).join("");
    $("more").hidden = rows.length <= shown; $("export").disabled = !rows.length;
  }

  /* ---------- one company ---------- */
  function open(k) {
    const r = view.rows.find(x => key(x) === k) || view.history.find(x => key(x) === k); if (!r) return;
    const e = engine.explain(r), ul = xs => `<ul>${xs.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`;
    const change = { revenue_from_operations: r.revenueChange, profit_for_year: r.profitChange };
    let body = `<div class="top"><div><h2 id="detail-title">${esc(r.symbol)} FY${r.year}</h2>${badge(r.priority)}</div><button id="close" type="button">Close</button></div>`;
    if (!has(r.score)) body += "<p style='margin-top:16px'>There are no usable figures for this statement, so the model could not assess it. Obtain the annual report and review it manually.</p>";
    else {
      body += `<p style="margin-top:16px">Anomaly score <strong>${score(r)} out of 100</strong>. That is the share of past statements that were less unusual.</p>`;
      body += r.selected ? `<h3>Why it was selected</h3>${ul(e.reasons.length ? e.reasons : ["The combination of ratios is unusual."])}<h3>What to check</h3>${ul([...new Set(e.checks)])}`
        : "<h3>Result</h3><p>Not selected. No extra checks are suggested beyond normal procedures.</p>";
      if (e.cautions.length) body += `<h3>Keep in mind</h3>${ul(e.cautions)}`;
      body += `<h3>Ratios</h3><div class="scroll"><table><thead><tr><th>Ratio</th><th class="n">Company</th><th class="n">Typical</th><th class="n">Usual range</th></tr></thead><tbody>${D.features.map((f, i) => `<tr><td>${D.labels[f]}</td><td class="n">${fmt(r.ratios[f])}</td><td class="n">${fmt(D.ranges.median[i])}</td><td class="n">${fmt(D.ranges.low[i])} to ${fmt(D.ranges.high[i])}</td></tr>`).join("")}</tbody></table></div>`;
      const past = view.history.filter(x => x.symbol === r.symbol).sort((a, b) => a.year - b.year);
      const charts = D.features.map((f, i) => { const c = lineChart(past.map(x => ({ x: x.year, v: x.ratios[f] })), D.labels[f], [D.ranges.low[i], D.ranges.high[i]], 300); return c && `<div><b>${D.labels[f]}</b>${c}</div>`; }).join("");
      if (charts) body += `<h3>Trend over the years</h3><p class="muted">Shaded area: usual range. Orange points: outside it.</p><div class="trends">${charts}</div>`;
    }
    body += `<h3>Statement figures</h3><div class="scroll"><table><thead><tr><th>Item</th><th class="n">₹ crore</th><th class="n">Change on last year</th></tr></thead><tbody>${D.amounts.map(c => `<tr><td>${AMOUNTS[c]}</td><td class="n">${has(r.amounts[c]) ? fmt(r.amounts[c]) : "–"}</td><td class="n">${has(change[c]) ? (change[c] >= 0 ? "+" : "") + (change[c] * 100).toFixed(1) + "%" : ""}</td></tr>`).join("")}</tbody></table></div>`;
    $("detail-body").innerHTML = body; $("tip").hidden = true;
    if (!$("detail").open) $("detail").showModal();
    $("detail").scrollTop = 0;
  }
  $("detail").addEventListener("click", e => { if (e.target === $("detail") || e.target.id === "close") $("detail").close(); });
  $("detail").addEventListener("close", () => { $("tip").hidden = true; });

  /* ---------- data and quality ---------- */
  function quality() {
    const n = view.rows.length, full = view.rows.filter(r => D.features.every(f => has(r.ratios[f]))).length;
    $("quality-note").textContent = view.note;
    $("coverage").innerHTML = D.features.map(f => { const c = view.rows.filter(r => has(r.ratios[f])).length; return `<tr><td>${D.labels[f]}</td><td class="n">${whole(c)} of ${whole(n)}</td><td class="n">${Math.round((c / n) * 100)}%</td></tr>`; }).join("");
    $("complete").textContent = `${whole(full)} of ${whole(n)} statements have all four ratios. A missing ratio is treated as normal, so it can hide a problem.`;
  }
  function message(text, bad) { $("message").textContent = text; $("message").className = bad ? "bad" : ""; }
  async function load(file) {
    if (!file) return;
    try {
      const { rowsRead, statements } = readUpload(await file.text(), D.amounts);
      const rows = engine.screen(statements), scored = rows.filter(r => has(r.score)).length, left = rowsRead - rows.length;
      if (!scored) throw new Error("No usable statements found. The model needs standalone, full-year figures.");
      const note = `${whole(rowsRead)} rows read, ${whole(scored)} scored.` + (left ? ` ${whole(left)} left out because they were consolidated, not full-year, quality-flagged, duplicate, or had no company or year.` : "") + (rows.length > scored ? ` ${whole(rows.length - scored)} had no usable figures.` : "");
      show({ name: `Your file, ${file.name}`, own: true, rows, history: rows, note });
      message(`${note} ${whole(rows.filter(r => r.selected).length)} selected for review.`);
    } catch (e) { message(e.message, true); }
    $("file").value = "";
  }

  /* ---------- downloads ---------- */
  function save(name, table) {
    const cell = v => { let s = v === null || v === undefined ? "" : String(v); if (typeof v === "string" && /^[=+\-@\t]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\uFEFF" + table.map(r => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const results = rows => [["company", "year", "priority", "score", "main_reason", ...D.features, "reasons", "recommended_checks", "cautions"],
    ...rows.map(r => { const e = has(r.score) && r.selected ? engine.explain(r) : { reasons: [], checks: [], cautions: [] };
      return [r.symbol, r.year, r.priority, has(r.score) ? +r.score.toFixed(2) : "", r.mainReason, ...D.features.map(f => r.ratios[f]), e.reasons.join(" "), [...new Set(e.checks)].join(" "), e.cautions.join(" ")]; })];

  /* ---------- wiring ---------- */
  function show(next) {
    view = next; shown = 50; $("search").value = ""; $("reason").value = "";
    $("priority").value = view.rows.some(r => r.selected) ? "selected" : "";
    $("source").innerHTML = `<span>${esc(view.name)}</span>` + (view.own ? "<button id='back' type='button'>Back to project dataset</button>" : "");
    spec = null; ask(""); list(); quality();
  }
  function route() {
    const id = ["ask", "review", "data", "model"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "ask";
    document.querySelectorAll("main > section").forEach(s => (s.hidden = s.id !== id));
    document.querySelectorAll("nav a").forEach(a => (a.hash === "#" + id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    if ($("detail").open) $("detail").close();
    scrollTo(0, 0);
  }
  document.addEventListener("click", e => {
    const o = e.target.closest("[data-open]"), why = e.target.closest("[data-reason]");
    if (o) open(o.dataset.open);
    if (why) { $("search").value = ""; $("priority").value = "selected"; $("reason").value = why.dataset.reason; shown = 50; list(); location.hash = "review"; }
    if (e.target.id === "back") { show(project); message(""); }
  });
  $("reason").innerHTML = "<option value=''>All</option>" + D.features.map(f => `<option>${D.labels[f]}</option>`).join("");
  $("ask-form").addEventListener("submit", e => { e.preventDefault(); generate($("question").value); });
  $("examples").addEventListener("click", e => { if (e.target.dataset.q !== undefined) ask(e.target.dataset.q); });
  ["search", "priority", "reason"].forEach(id => $(id).addEventListener("input", () => { shown = 50; list(); }));
  $("more").addEventListener("click", () => { shown += 100; list(); });
  $("export").addEventListener("click", () => save("expenseguard_review_list.csv", results(filtered())));
  $("export-all").addEventListener("click", () => save("expenseguard_all_results.csv", results(view.rows)));
  $("template").addEventListener("click", () => save("expenseguard_template.csv", [["symbol", "fy_end_year", ...D.amounts], ["COMPANY_A", 2025, 1000, 90, 1020, 900, 100, 25, 1500], ["COMPANY_A", 2026, 1100, 2, 1120, 1115, 260, 30, 1600], ["COMPANY_B", 2026, 500, 45, 510, 450, 50, 12, 800]]));
  $("file").addEventListener("change", e => load(e.target.files[0]));
  const drop = $("drop");
  ["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", e => load(e.dataTransfer.files[0]));
  addEventListener("hashchange", route);

  const about = `<ol>
    <li><strong>Reads</strong> seven figures from each company's annual statement.</li>
    <li><strong>Calculates</strong> four ratios, so companies of different sizes can be compared.</li>
    <li><strong>Compresses</strong> the ratios with PCA into three components, keeping ${(S.variance * 100).toFixed(1)}% of the variation.</li>
    <li><strong>Scores</strong> each statement with a One-Class SVM that learned the normal pattern from ${whole(S.trained)} past statements.</li>
    <li><strong>Selects</strong> the most unusual ${D.reviewRate * 100}% of FY${D.reviewYear}. Uploaded files are held to the same cut-off.</li>
    <li><strong>Explains</strong> each selection by setting one ratio at a time back to normal and measuring how far the score falls, then suggests checks.</li></ol>
    <h2>Priority levels</h2><ul>
    <li>${badge("High")}: selected, and at least two ratios are far from normal.</li>
    <li>${badge("Elevated")}: selected, with fewer than two ratios far from normal.</li>
    <li>${badge("Routine")}: not selected.</li>
    <li>${badge("Not scored")}: no usable figures. Review these manually.</li></ul>
    <h2>Limits</h2><ul>
    <li>It finds unusual figures. It does not detect or prove fraud.</li>
    <li>The data has no confirmed audit outcomes, so real-world accuracy is unknown. On artificial anomalies planted in past data, average precision was ${S.quality.toFixed(2)} (1.00 is perfect).</li>
    <li>The score is a rank against past statements, not a probability of wrongdoing.</li>
    <li>Banks, insurers and other financial companies report differently, so read their flags with care.</li></ul>
    <h2>How the screen is generated</h2><p>Your request is turned into a screen plan by language rules that run in this browser. The plan picks from a fixed set of tables, charts and cards, and every number comes from the model's results.</p>`;
  $("about").innerHTML = about;
  ui = window.ExpenseGuardGenUI.create({ D, engine, view: () => view, about, helpers: { esc, whole, money, score, badge, key, fmt, has, lineChart } });
  show(project); route();
})();
