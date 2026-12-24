// The Net worth page's accounts, goals and monthly snapshots, saved in networth.json in the data
// folder on this computer. Everything is cleaned by public/lib/networth.js before it's stored, so a
// bad request can't store anything odd. Nothing here talks to a bank: values are typed in.
import * as store from "./store.js";
import { clean, cleanSnapshot, withSnapshot } from "../public/lib/networth.js";

export const load = () => clean(store.read("networth", {}));

// Replaces the accounts and goals; the snapshots stay as they are.
export function save(body) {
  const doc = clean({ ...body, snapshots: load().snapshots });
  store.write("networth", doc);
  return doc;
}

// Adds this month's snapshot, or with `replace` (Save snapshot now) puts it in place of the one saved.
export function snapshot(body) {
  const doc = load();
  doc.snapshots = withSnapshot(doc.snapshots, cleanSnapshot(body || {}), !!body?.replace).slice(-600);
  store.write("networth", doc);
  return doc;
}

export function removeSnapshot(month) {
  const doc = load();
  const left = doc.snapshots.filter((s) => s.month !== month);
  if (left.length !== doc.snapshots.length) store.write("networth", { ...doc, snapshots: left });
  return { ...doc, snapshots: left };
}
