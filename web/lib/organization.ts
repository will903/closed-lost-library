import type { Synced } from "../app/accounts";

export const statuses = ["Revisit now", "Later", "Do not pursue"];
export type Plan = { status: string; tags: string[]; next: string };
export const blankPlan: Plan = { status: "", tags: [], next: "" };
export const blankFilters = {
  status: "",
  reason: "",
  from: "",
  to: "",
  min: "",
  max: "",
  tag: "",
};
export type Filters = typeof blankFilters;
export type Organization = {
  plans: Record<string, Plan>;
  notes: Record<string, { text: string; date: string }[]>;
  filters: Filters;
};
export type Change =
  | { kind: "plan"; id: string; value: Plan }
  | { kind: "note"; id: string; value: string }
  | { kind: "filters"; value: Filters };

function date(value: string) {
  return (
    !value ||
    (/^\d{4}-\d\d-\d\d$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value)
  );
}
export function validate(change: Change): Change {
  if (
    change.kind === "note" &&
    typeof change.value === "string" &&
    change.value.trim() &&
    change.value.length <= 1200
  )
    return { ...change, value: change.value.trim() };
  if (change.kind === "plan") {
    const { status, tags, next } = change.value;
    if (
      ["", ...statuses].includes(status) &&
      typeof next === "string" &&
      date(next) &&
      Array.isArray(tags) &&
      tags.length <= 20 &&
      tags.every((t) => typeof t === "string" && t.trim().length <= 40)
    ) {
      const unique = new Map<string, string>();
      for (const tag of tags)
        if (tag.trim()) unique.set(tag.trim().toLowerCase(), tag.trim());
      return { ...change, value: { status, tags: [...unique.values()], next } };
    }
  }
  if (change.kind === "filters") {
    const f = change.value;
    if (
      Object.keys(f).length === Object.keys(blankFilters).length &&
      Object.keys(blankFilters).every(
        (k) =>
          typeof f[k as keyof Filters] === "string" &&
          f[k as keyof Filters].length <= 200,
      ) &&
      ["", "Unassigned", ...statuses].includes(f.status) &&
      date(f.from) &&
      date(f.to) &&
      (!f.to || f.from <= f.to) &&
      [f.min, f.max].every(
        (n) => !n || (/^\d+(\.\d+)?$/.test(n) && Number.isFinite(Number(n))),
      ) &&
      (!f.min || !f.max || Number(f.min) <= Number(f.max))
    )
      return change;
  }
  throw Error("Invalid entry");
}

export function matchesFilters(d: Synced, plan: Plan, f: Filters) {
  const closed = new Date(d.date + " UTC").toISOString().slice(0, 10);
  return (
    (!f.status || (plan.status || "Unassigned") === f.status) &&
    (!f.reason || d.category === f.reason) &&
    (!f.tag ||
      plan.tags.some((t) => t.toLowerCase() === f.tag.toLowerCase())) &&
    (!f.from || closed >= f.from) &&
    (!f.to || closed <= f.to) &&
    ((!f.min && !f.max) ||
      (d.amount != null &&
        Number.isFinite(d.amount) &&
        (!f.min || d.amount >= Number(f.min)) &&
        (!f.max || d.amount <= Number(f.max))))
  );
}
