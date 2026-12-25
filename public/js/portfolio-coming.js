// The portfolio page's "Coming up" section: each holding's next earnings report and its next
// ex-dividend date within 90 days, soonest first (comingUp in company-dates.js, from
// /api/company-dates). Hidden when nothing is coming up or the dates can't be fetched.
import { api, esc } from "./api.js";
import { $, pageUrl } from "./site.js";
import { loc, lang } from "./i18n.js";
import { comingUp } from "./company-dates.js";

const DAYS = 90, SHOWN = 12;

// `box`: the section's element; `yahoo(symbol)`: the page's symbol as the app's own.
export function createComing({ box, yahoo }) {
  let data = {}, asked = "", last = [];

  async function fetchFor(syms) {
    const key = syms.join(",");
    if (key === asked) return;
    asked = key;
    try {
      const got = await api.get(`/api/company-dates?symbols=${encodeURIComponent(key)}`);
      if (asked !== key) return;
      data = got || {};
    } catch {
      if (asked !== key) return;
      data = {};
    }
    draw(last);
  }

  function draw(rows) {
    last = rows;
    const by = new Map(rows.map((r) => [yahoo(r.symbol), r]));
    const events = comingUp(Object.fromEntries(Object.entries(data).filter(([s]) => by.has(s))), DAYS);
    box.hidden = !events.length;
    if (!events.length) return;
    const soon = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
    $("#comingRows").innerHTML = events.slice(0, SHOWN).map((e) => {
      const r = by.get(e.symbol);
      const d = new Date(`${e.date}T12:00:00Z`);
      const facts = [soon.format(e.days, "day")];
      if (e.kind === "earnings") {
        if (e.estimate) facts.push(loc("expected"));
        if (e.eps != null) facts.push(loc("EPS estimate {eps}", { eps: e.eps.toLocaleString(lang, { maximumFractionDigits: 2 }) }));
      }
      const name = r.name && r.name !== r.label && r.name !== r.symbol ? ` <span class="muted">${esc(r.name)}</span>` : "";
      const tip = e.kind === "exdiv" ? loc("Shares bought on or after this date don't get that dividend.") : "";
      return `<a class="ev" href="${esc(pageUrl(e.symbol))}"${tip ? ` title="${esc(tip)}"` : ""}><span class="dt"><b>${d.toLocaleDateString(lang, { day: "numeric", timeZone: "UTC" })}</b><small>${esc(d.toLocaleDateString(lang, { month: "short", timeZone: "UTC" }))}</small></span><span class="what"><b>${esc(r.label)}${name}</b><small>${esc(facts.join(" · "))}</small></span><span class="cc${e.kind === "earnings" ? " big" : ""}">${e.kind === "earnings" ? loc("Earnings") : loc("Ex-dividend")}</span></a>`;
    }).join("");
    $("#comingNote").textContent = events.length > SHOWN ? loc("the next {n} of {of}", { n: SHOWN, of: events.length }) : loc("next {n} days", { n: DAYS });
  }

  return {
    update(rows) {
      draw(rows);
      fetchFor([...new Set(rows.map((r) => yahoo(r.symbol)))].sort().slice(0, 300));
    },
  };
}
