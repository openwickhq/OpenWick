// Yahoo's cookie and "crumb": some of its answers (company calendars, option chains) need both. One
// session is shared by everything that asks, made again after 6 hours or when Yahoo refuses it.
export const UA = { "User-Agent": "Mozilla/5.0" };
const HOUR_MS = 3600e3;

let session = null; // { cookie, crumb, at }
let pending = null;
async function newSession() {
  const fetch = globalThis.fetch; // the proxy-aware one (lib/proxy.js swaps it)
  const home = await fetch("https://fc.yahoo.com/", { headers: UA, redirect: "manual", signal: AbortSignal.timeout(10000) });
  const cookie = (home.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).filter(Boolean).join("; ");
  if (!cookie) throw new Error("Yahoo sent no cookie");
  const res = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { ...UA, Cookie: cookie }, signal: AbortSignal.timeout(10000) });
  const crumb = (await res.text()).trim();
  if (!res.ok || !crumb || crumb.length > 40 || /[<\s{]/.test(crumb)) throw new Error(`Yahoo gave no crumb (HTTP ${res.status})`);
  return { cookie, crumb, at: Date.now() };
}
export async function getSession(force = false) {
  if (!force && session && Date.now() - session.at < 6 * HOUR_MS) return session;
  pending ||= newSession().then((s) => (session = s)).finally(() => (pending = null));
  return pending;
}
export const resetSession = () => (session = null);

// A Yahoo address that needs the session, with the crumb added: the response (made again once when
// the crumb has expired).
export async function yahooFetch(url, { timeout = 12000 } = {}) {
  for (const retry of [false, true]) {
    const s = await getSession(retry);
    const res = await globalThis.fetch(`${url}${url.includes("?") ? "&" : "?"}crumb=${encodeURIComponent(s.crumb)}`, { headers: { ...UA, Cookie: s.cookie, Accept: "application/json" }, signal: AbortSignal.timeout(timeout) });
    if ((res.status === 401 || res.status === 403) && !retry) continue;
    return res;
  }
}
