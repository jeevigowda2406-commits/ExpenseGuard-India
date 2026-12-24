/* Generative UI, step 1: turns a request into a screen description ("spec").
   The spec is plain data: {title, reading, filter, blocks:[{type, ...}]}. genui.js draws it.
   This planner uses language rules and runs offline. A live AI model could replace plan() as long as it returns the same spec. */
(function (root) {
  "use strict";
  const has = v => v !== null && v !== undefined && Number.isFinite(v);
  const RATIO_WORDS = [
    ["cfo_to_profit", /cash[\s-]?flows?( to profit)?|operating cash|cash conversion|\bcfo\b/],
    ["expense_to_income", /expenses?( to income)?|costs?\b|spending/],
    ["net_profit_margin", /(net )?(profit )?margins?|profitability/],
    ["cash_to_assets", /cash( to assets| balances?| holdings?| levels?)?\b|liquidity/],
  ];
  const LOW = "weak|low|lowest|poor|negative|bad|thin|little|less|falling", HIGH = "high|highest|strong|excess|excessive|large|heavy|big|elevated|rising";
  const AMOUNT_WORDS = [["revenue_from_operations", /revenues?|sales|turnover/, "Revenue"], ["profit_for_year", /profits?/, "Profit"], ["total_assets", /total assets/, "Total assets"]];
  // Words that are also stock symbols. They count as a company only when typed in capitals.
  const PLAIN = new Set("a about above all an and are as at audit bank banks below best big by can cash chart check checks companies company compare cost data do expense explain find firms first flag flagged for from give had has have high how i idea in income is it list loss low make many margin me most my next not of on only or over plan profit rate review risk risky sales score sector show start table than that the their them then there these this to top trend unusual up us versus vs was we weak what where which who why with year years you your insurers insurance finance financial global india power steel".split(" "));

  function findCompanies(text, known) {
    const words = text.replace(/[?,;:!'"()]/g, " ").replace(/\.(\s|$)/g, " ").split(/\s+/).filter(Boolean), hits = [];
    for (let i = 0; i < words.length; i++) {
      for (let n = 3; n >= 1; n--) {
        const part = words.slice(i, i + n); if (part.length < n) continue;
        const symbol = part.join("").toUpperCase();
        if (!known.has(symbol)) continue;
        if (n === 1 && PLAIN.has(words[i].toLowerCase()) && words[i] !== symbol) continue;
        if (!hits.includes(symbol)) hits.push(symbol);
        i += n - 1; break;
      }
    }
    return hits;
  }

  function readFilter(q, D) {
    const f = {}, reading = []; let t = q;
    const take = re => { const m = t.match(re); if (m) t = t.replace(m[0], " "); return m; };
    f.ratios = []; f.amounts = [];
    if (take(/not scored|unscored|missing (data|figures|values)|no (data|figures)|incomplete/)) { f.priority = "Not scored"; reading.push("no usable figures"); }
    let m = take(/(high|elevated|routine|top|highest|moderate|low)[\s-]*(priority|risk|alert)/);
    if (m && !f.priority) {
      f.priority = { high: "High", top: "High", highest: "High", elevated: "Elevated", moderate: "Elevated", low: "Routine", routine: "Routine" }[m[1]];
      reading.push(`${f.priority} priority`);
    } else if (!f.priority && (m = take(/\b(elevated|routine)\b/))) { f.priority = m[1] === "routine" ? "Routine" : "Elevated"; reading.push(`${f.priority} priority`); }
    if (take(/\b(loss|losses|loss[\s-]making|unprofitable|losing money)\b([\s-]making)?/)) { f.amounts.push({ c: "profit_for_year", op: "<", v: 0 }); reading.push("made a loss"); }
    const sector = take(/\b(banks?|banking|insurers?|insurance|nbfcs?)\b/);
    if (sector) { f.sector = /bank/.test(sector[1]) ? "bank" : /insur/.test(sector[1]) ? "insurer" : "nbfc"; reading.push({ bank: "banks", insurer: "insurers", nbfc: "NBFCs" }[f.sector]); }
    const NUM = "(-?[\\d,]*\\.?\\d+)\\s*(%)?";
    const OVER = "(above|over|more than|greater than|at least|exceeding|>)", UNDER = "(below|under|less than|lower than|at most|<)";
    const compare = (source, percent) => {
      const x = take(new RegExp(`(?:${source})(?: is| are| was)?\\s*(?:${OVER}|${UNDER})\\s*₹?\\s*${NUM}`));
      if (!x) return null;
      const g = x.slice(-4); let v = Number(g[2].replace(/,/g, "")); if (g[3] && percent) v /= 100;
      return { op: g[0] ? ">" : "<", v };
    };
    const score = compare("score", false);
    if (score) { f.score = score; reading.push(`score ${score.op === ">" ? "above" : "below"} ${score.v}`); }
    for (const [c, re, label] of AMOUNT_WORDS) {
      if (c === "profit_for_year" && /profit margin/.test(t)) continue;
      const x = compare(re.source, false);
      if (x) { f.amounts.push({ c, ...x }); reading.push(`${label.toLowerCase()} ${x.op === ">" ? "above" : "below"} ₹${x.v.toLocaleString("en-IN")} crore`); }
    }
    const mentioned = [];
    for (const [r, re] of RATIO_WORDS) {
      const s = re.source, label = D.labels[r].toLowerCase(), x = compare(s, true);
      if (x) { f.ratios.push({ r, ...x }); reading.push(`${label} ${x.op === ">" ? "above" : "below"} ${x.v}`); mentioned.push(r); continue; }
      const side = take(new RegExp(`\\b(?:(${LOW})|(${HIGH}))\\s+(?:${s})`)) || take(new RegExp(`(?:${s})\\s+(?:is |are |looks? |was )?(?:too |very |unusually )?\\b(?:(${LOW})|(${HIGH}))\\b`));
      if (side) {
        const low = new RegExp(`\\b(${LOW})\\b`).test(side[0]);
        f.ratios.push({ r, side: low ? "low" : "high" }); reading.push(`${label} unusually ${low ? "low" : "high"}`); mentioned.push(r);
      } else if (take(re)) mentioned.push(r);
    }
    // Cash flow to profit cannot be calculated for a loss, so use the cash flow itself.
    const weak = f.ratios.findIndex(x => x.r === "cfo_to_profit" && x.side === "low");
    if (weak >= 0 && f.amounts.some(x => x.c === "profit_for_year" && x.op === "<" && x.v <= 0)) {
      f.ratios.splice(weak, 1); f.amounts.push({ c: "cfo", op: "<", v: 0 });
      reading.splice(reading.indexOf("cash flow to profit unusually low"), 1, "negative operating cash flow");
      mentioned.splice(mentioned.indexOf("cfo_to_profit"), 1);
    }
    if (!f.priority && /\b(high)\b/.test(t)) { f.priority = "High"; reading.push("High priority"); }
    if (!f.priority && /\b(flag(ged)?|select(ed)?|unusual|anomal(y|ies|ous)|suspicious|risky|risks?|review|abnormal|red flags?|priorit(y|ies|ise|ize))\b/.test(t)) { f.selected = true; reading.push("selected for review"); }
    m = t.match(/\b(?:top|first|worst|list)\s+(\d{1,3})\b|\b(\d{1,3})\s+(?:most|companies|firms|worst|riskiest)/);
    const limit = m ? Math.max(1, Math.min(100, Number(m[1] || m[2]))) : null;
    return { f, reading, mentioned, limit };
  }

  const used = f => !!(f.priority || f.selected || f.sector || f.score || f.reason || f.ratios.length || f.amounts.length);

  function match(rows, f, D) {
    const test = (v, x) => has(v) && (x.op === ">" ? v > x.v : v < x.v);
    return rows.filter(r => (!f.priority || r.priority === f.priority) && (!f.selected || r.selected) && (!f.sector || r.sector === f.sector)
      && (!f.reason || r.mainReason === f.reason) && (!f.score || test(r.score, f.score)) && f.amounts.every(x => test(r.amounts[x.c], x))
      && f.ratios.every(x => { const v = r.ratios[x.r], k = D.features.indexOf(x.r); return x.side ? has(v) && (x.side === "low" ? v < D.ranges.low[k] : v > D.ranges.high[k]) : test(v, x); }));
  }

  const none = () => ({ ratios: [], amounts: [] });
  const overview = () => ({ title: "Where to start", reading: "", filter: { ...none(), selected: true }, blocks: [
    { type: "metrics", overview: true }, { type: "table", limit: 5 }, { type: "reasons" }, { type: "trend", ratio: "net_profit_margin" }] });

  /* ctx: {D, rows, history, previous} */
  function plan(question, ctx) {
    const { D, rows, history, previous } = ctx, q = " " + question.toLowerCase().replace(/[?!]/g, " ").replace(/\s+/g, " ").trim() + " ";
    if (!q.trim() || /^ (overview|summary|summarise|summarize|start|home|where (do|should) i start.*|what should i (do|check|review) first.*|give me (an? )?(overview|summary).*|show (me )?(the )?(overview|summary).*) $/.test(q)) return overview();
    if (/how (does|do) (it|this|the (ai|model|score|system))|what is (pca|one[\s-]class|the (model|score))|limitations?|how accurate|accuracy|\bfraud\b/.test(q)) return { title: "How the result is produced", reading: "", filter: none(), blocks: [{ type: "about" }] };

    const companies = findCompanies(question, new Set(history.map(r => r.symbol)));
    let rest = question; companies.forEach(c => { rest = rest.replace(new RegExp(c.split("").map(x => x.replace(/[^\w]/g, "\\$&")).join("\\s*"), "i"), " "); });
    let { f, reading, mentioned, limit } = readFilter(" " + rest.toLowerCase().replace(/[?!]/g, " ") + " ", D);
    const wants = {
      trend: /\b(trends?|over (time|the years)|history|years?|changed?|growth)\b/.test(q), checks: /\b(checks?|checklist|plan|steps|procedures?|what (should|to) (i|we)? ?(do|test|verify)|work ?plan|recommend\w*)\b/.test(q),
      why: /\b(why|reasons?|causes?|explain|drivers?|breakdown)\b/.test(q), count: /\b(how many|count|number of|share of|percentage)\b/.test(q),
      spread: /\b(distribution|spread|histogram|typical|usual|range|average|median)\b/.test(q), compare: /\b(compare|comparison|versus|vs|against|difference)\b/.test(q),
    };

    if (companies.length > 1) return { title: companies.slice(0, 4).join(" and ").replace(/ and (?=.* and )/g, ", ") + " compared", reading: "latest statement of each company", filter: none(), blocks: [
      { type: "compare", symbols: companies.slice(0, 4) }, ...(mentioned.length ? mentioned : D.features).slice(0, 4).map(ratio => ({ type: "trend", ratio, symbols: companies.slice(0, 4) }))] };
    if (companies.length === 1) {
      const symbol = companies[0], blocks = [];
      if (wants.trend && !wants.why && !wants.checks) blocks.push(...(mentioned.length ? mentioned : D.features).map(ratio => ({ type: "trend", ratio, symbols: [symbol] })), { type: "company", symbol });
      else blocks.push({ type: "company", symbol }, ...(mentioned.length ? mentioned : D.features).map(ratio => ({ type: "trend", ratio, symbols: [symbol] })));
      return { title: symbol, reading: wants.compare ? "latest statement. No second company was found in this data; use its stock symbol" : "latest statement", filter: none(), blocks };
    }

    // A follow-up such as "only banks" narrows the screen before it.
    if (previous && used(previous.filter) && /^ (only|now|just|and|also|of (these|those)|among (these|those)|from (these|those))\b|\b(of|among|in) (these|those|them)\b/.test(q) && (used(f) || Object.values(wants).some(Boolean))) {
      const p = previous.filter;
      f = { ...p, ...f, ratios: [...p.ratios, ...f.ratios], amounts: [...p.amounts, ...f.amounts], priority: f.priority || p.priority, selected: f.selected || p.selected };
      reading = [...(previous.reading ? previous.reading.split(", ") : []), ...reading.filter(x => !(previous.reading || "").split(", ").includes(x))];
    }
    const asked = Object.values(wants).some(Boolean) || limit || /\b(companies|firms|show|list|which|find|all)\b/.test(q);
    const scope = used(f);
    if (!scope && !mentioned.length && !wants.checks && !wants.why && !wants.count && !limit && !(asked && /\b(companies|firms|statements)\b/.test(q)))
      return { title: "I could not turn that into a screen", reading: "", filter: none(), unclear: true, blocks: [{ type: "help" }] };

    if (!scope && (wants.checks || wants.why || limit)) { f.selected = true; reading.push("selected for review"); }
    const blocks = [], filter = f;
    if (mentioned.length && !used(f)) {
      mentioned.slice(0, 2).forEach(ratio => blocks.push({ type: "spread", ratio }, { type: "trend", ratio }));
      f = { ...f, selected: true, reason: mentioned.length === 1 ? D.labels[mentioned[0]] : undefined };
      return { title: mentioned.slice(0, 2).map(r => D.labels[r]).join(" and "), reading: "all statements, then those selected because of it", filter: f, blocks: [...blocks, { type: "table", limit: limit || 10 }] };
    }
    const found = match(rows, filter, D).length;
    if (!found) blocks.push({ type: "empty" });
    else {
      if (wants.count || !(wants.checks || wants.why || wants.trend)) blocks.push({ type: "metrics" });
      if (wants.checks) blocks.push({ type: "checklist" });
      if (wants.why) blocks.push({ type: "reasons" });
      blocks.push({ type: "table", limit: limit || 10 });
      if (!wants.why && !wants.count && filter.priority !== "Routine" && filter.priority !== "Not scored" && !filter.reason) blocks.push({ type: "reasons" });
      if (wants.trend) (mentioned.length ? mentioned : ["net_profit_margin"]).slice(0, 2).forEach(ratio => blocks.push({ type: "trend", ratio, filtered: true }));
      else if (mentioned.length || wants.spread) (mentioned.length ? mentioned : ["net_profit_margin"]).slice(0, 2).forEach(ratio => blocks.push({ type: "spread", ratio, highlight: true }));
    }
    const kind = filter.sector ? { bank: "Banks", insurer: "Insurers", nbfc: "NBFCs" }[filter.sector] : "Companies";
    const title = wants.checks ? "Audit checklist" : wants.why ? "Why companies were selected" : limit ? `Top ${limit} ${kind.toLowerCase()}` : `${kind} matching your request`;
    return { title, reading: reading.join(", "), filter, blocks };
  }

  root.ExpenseGuardPlanner = { plan, match, overview };
})(typeof window !== "undefined" ? window : globalThis);
