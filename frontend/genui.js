/* Generative UI, step 2: draws a screen description from a fixed catalogue of blocks.
   Blocks only ever read model results, so a request can change the layout but never the numbers. */
(function (root) {
  "use strict";
  function create({ D, engine, view, helpers, about }) {
    const { esc, whole, money, score, badge, key, fmt, has, lineChart } = helpers;
    const latest = symbol => { const inView = view().rows.filter(r => r.symbol === symbol), from = inView.length ? inView : view().history.filter(r => r.symbol === symbol); return from.reduce((a, b) => (a && a.year > b.year ? a : b), null); };
    const open = r => `data-open="${esc(key(r))}"`;
    const ul = xs => `<ul>${xs.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`;
    const median = v => { v.sort((a, b) => a - b); const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
    const range = f => { const k = D.features.indexOf(f); return [D.ranges.low[k], D.ranges.high[k]]; };
    const box = (wide, title, body) => `<section class="block${wide ? " wide" : ""}">${title ? `<h2>${title}</h2>` : ""}${body}</section>`;

    const catalogue = {
      metrics(b, rows) {
        const items = [["Matching statements", rows.length], ["Selected for review", rows.filter(r => r.selected).length], ["High priority", rows.filter(r => r.priority === "High").length], ["Without usable figures", rows.filter(r => !has(r.score)).length]];
        if (b.overview) items[0] = ["Statements read", view().rows.length], items[3] = ["Without usable figures", view().rows.filter(r => !has(r.score)).length];
        return box(true, "", `<dl class="figures">${items.map(([k, v]) => `<div><dt>${k}</dt><dd>${whole(v)}</dd></div>`).join("")}</dl>`);
      },
      table(b, rows) {
        const cut = rows.slice(0, b.limit);
        if (!cut.length) return box(true, "", "<p>No company was selected because of this ratio.</p>");
        return box(true, cut.length < rows.length ? `First ${whole(cut.length)} of ${whole(rows.length)}` : `${whole(rows.length)} ${rows.length === 1 ? "company statement" : "company statements"}`,
          `<div class="scroll"><table><thead><tr><th>Company</th><th>Priority</th><th class="n">Score / 100</th><th>Main reason</th><th class="n">Revenue (₹ crore)</th><th class="n">Profit (₹ crore)</th></tr></thead><tbody class="rows">${cut.map(r => `<tr ${open(r)}><td><button type="button">${esc(r.symbol)}</button> FY${r.year}</td><td>${badge(r.priority)}</td><td class="n">${score(r)}</td><td>${esc(r.mainReason || "–")}</td><td class="n">${money(r.amounts.revenue_from_operations)}</td><td class="n">${money(r.amounts.profit_for_year)}</td></tr>`).join("")}</tbody></table></div>`);
      },
      reasons(b, rows) {
        const n = {}; rows.filter(r => r.selected).forEach(r => (n[r.mainReason] = (n[r.mainReason] || 0) + 1));
        const list = Object.entries(n).sort((a, c) => c[1] - a[1]); if (!list.length) return "";
        return box(false, "Main reasons for selection", list.map(([k, v]) => `<button class="bar" type="button" data-reason="${esc(k)}" data-tip="${esc(k)}: ${v} selected. Click to list them."><span>${esc(k)}</span><i style="width:${(v / list[0][1]) * 100}%"></i><b>${v}</b></button>`).join(""));
      },
      trend(b, rows) {
        const label = D.labels[b.ratio];
        if (b.symbols) return b.symbols.map(s => {
          const c = lineChart(view().history.filter(r => r.symbol === s).sort((x, y) => x.year - y.year).map(r => ({ x: r.year, v: r.ratios[b.ratio] })), `${s} ${label}`, range(b.ratio), 480);
          return c ? box(false, `${b.symbols.length > 1 ? esc(s) + ": " : ""}${label}`, c) : "";
        }).join("");
        const keep = b.filtered ? new Set(rows.map(r => r.symbol)) : null, years = new Map();
        view().history.forEach(r => { if (has(r.ratios[b.ratio]) && (!keep || keep.has(r.symbol))) years.set(r.year, [...(years.get(r.year) || []), r.ratios[b.ratio]]); });
        const c = lineChart([...years].sort((x, y) => x[0] - y[0]).map(([x, v]) => ({ x, n: v.length, v: median(v) })), "Median " + label, null, 480);
        return c ? box(false, `${label}: median by year${keep ? " for these companies" : ""}`, c) : "";
      },
      spread(b, rows) {
        const [lo, hi] = range(b.ratio), k = D.features.indexOf(b.ratio), v = view().rows.map(r => r.ratios[b.ratio]).filter(has);
        const groups = [["Unusually low", v.filter(x => x < lo).length, `below ${fmt(lo)}`], ["Usual range", v.filter(x => x >= lo && x <= hi).length, `${fmt(lo)} to ${fmt(hi)}`], ["Unusually high", v.filter(x => x > hi).length, `above ${fmt(hi)}`], ["Not available", view().rows.length - v.length, "missing figures"]];
        const top = Math.max(...groups.map(g => g[1]), 1);
        return box(false, `${D.labels[b.ratio]} across all statements`, groups.map(([n, c, t]) => `<div class="bar" tabindex="0" data-tip="${n} (${t}): ${whole(c)} statements"><span>${n}<small>${t}</small></span><i style="width:${(c / top) * 100}%"></i><b>${whole(c)}</b></div>`).join("") + `<p class="muted">Typical value: ${fmt(D.ranges.median[k])}</p>`);
      },
      company(b) {
        const r = latest(b.symbol); if (!r) return "";
        const e = engine.explain(r), head = `<div class="top"><p>${badge(r.priority)}${has(r.score) ? `, score <strong>${score(r)} out of 100</strong>` : ""}, FY${r.year}</p><button type="button" ${open(r)}>Full details</button></div>`;
        if (!has(r.score)) return box(true, "", head + "<p>There are no usable figures for this statement. Obtain the annual report and review it manually.</p>");
        const body = r.selected ? `<div class="pair"><div><h3>Why it was selected</h3>${ul(e.reasons.length ? e.reasons : ["The combination of ratios is unusual."])}</div><div><h3>What to check</h3>${ul([...new Set(e.checks)])}</div></div>` : "<p>Not selected. No extra checks are suggested beyond normal procedures.</p>";
        return box(true, "", head + body + (e.cautions.length ? `<h3>Keep in mind</h3>${ul(e.cautions)}` : ""));
      },
      compare(b) {
        const rs = b.symbols.map(latest).filter(Boolean), line = (n, f) => `<tr><td>${n}</td>${rs.map(r => `<td class="n">${f(r)}</td>`).join("")}</tr>`;
        return box(true, "", `<div class="scroll"><table><thead><tr><th>Measure</th>${rs.map(r => `<th class="n">${esc(r.symbol)} FY${r.year}</th>`).join("")}</tr></thead><tbody>
          ${line("Priority", r => badge(r.priority))}${line("Score / 100", score)}${line("Main reason", r => esc(r.mainReason || "–"))}
          ${D.features.map((f, k) => line(D.labels[f], r => { const v = r.ratios[f]; return fmt(v) + (has(v) && (v < D.ranges.low[k] || v > D.ranges.high[k]) ? `<small>${v < D.ranges.low[k] ? "unusually low" : "unusually high"}</small>` : ""); })).join("")}
          ${line("Revenue (₹ crore)", r => money(r.amounts.revenue_from_operations))}${line("Profit (₹ crore)", r => money(r.amounts.profit_for_year))}</tbody></table></div><p>${rs.map(r => `<button type="button" ${open(r)}>${esc(r.symbol)} details</button>`).join(" ")}</p>`);
      },
      checklist(b, rows) {
        const from = (b.symbols ? b.symbols.map(latest) : rows).filter(r => r && r.selected), steps = new Map();
        from.forEach(r => new Set(engine.explain(r).checks).forEach(c => steps.set(c, [...(steps.get(c) || []), r])));
        if (!steps.size) return box(true, "", "<p>No extra checks are suggested, because none of these companies were selected.</p>");
        return box(true, "Checks to carry out", [...steps].sort((a, c) => c[1].length - a[1].length).map(([c, rs]) => `<div class="step"><label><input type="checkbox"> <span>${esc(c)}</span></label><p class="muted">${rs.map(r => `<button class="link" type="button" ${open(r)}>${esc(r.symbol)}</button>`).join(", ")}</p></div>`).join(""));
      },
      empty: () => box(true, "", "<p>No statements match all of these conditions. Try removing one, for example the priority or the ratio.</p>"),
      help: () => box(true, "", "<p>Ask about companies, priorities, reasons, ratios, sectors, trends or checks. The examples above show what works. For a company, use its stock symbol, such as MTNL.</p>"),
      about: () => box(true, "", `<div class="prose">${about}</div>`),
    };

    /* Unknown block types are ignored, so a faulty spec cannot break the screen. */
    function render(spec) {
      const rows = root.ExpenseGuardPlanner.match(view().rows, spec.filter, D);
      return spec.blocks.map(b => (Object.hasOwn(catalogue, b.type) ? catalogue[b.type](b, rows) : "")).join("");
    }
    return { render };
  }
  root.ExpenseGuardGenUI = { create };
})(typeof window !== "undefined" ? window : globalThis);
