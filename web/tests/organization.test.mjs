import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../lib/store.ts";
import {
  validate,
  blankFilters,
  blankPlan,
  matchesFilters,
} from "../lib/organization.ts";
test("account plans, opportunity notes and filters survive snapshot replacement and respect owner boundaries", () => {
  const db = openStore(":memory:");
  try {
    const owner = "owner@example.com",
      eligible = new Map([
        ["a", "company"],
        ["b", "company"],
      ]);
    const save = (change) => db.organize(owner, eligible, validate(change));
    const read = () => db.organization(owner, eligible, blankFilters);
    db.save({}, [{ id: "a" }, { id: "b" }]);
    save({
      kind: "plan",
      id: "a",
      value: {
        status: "Later",
        next: "2027-03-04",
        tags: [" Pilot ", "pilot", "Retail"],
      },
    });
    save({ kind: "note", id: "b", value: "Agency renewed" });
    save({
      kind: "filters",
      value: { ...blankFilters, status: "Later", min: "1200" },
    });
    db.save({}, []);
    assert.deepEqual(db.organization(owner, new Map(), blankFilters).notes, {});
    db.save({}, [{ id: "b" }, { id: "a" }]);
    const data = read();
    assert.equal(data.plans.company.status, "Later");
    assert.equal(data.plans.company.next, "2027-03-04");
    assert.equal(data.plans.company.tags.length, 2);
    assert.equal(data.notes.b[0].text, "Agency renewed");
    assert.equal(data.notes.a, undefined);
    assert.equal(data.filters.min, "1200");
    assert.deepEqual(
      db.organization("other@example.com", eligible, blankFilters),
      { plans: {}, notes: {}, filters: blankFilters },
    );
    assert.throws(() => save({ kind: "note", id: "unrelated", value: "test" }));
    db.clear();
    assert.deepEqual(read(), { plans: {}, notes: {}, filters: blankFilters });
  } finally {
    db.close();
  }
});
test("filters are inclusive, combine within one deal and exclude unknown totals only for amount ranges", () => {
  const d = { date: "Dec 25, 2026", amount: 0, category: "Timing" };
  const f = {
    ...blankFilters,
    status: "Later",
    reason: "Timing",
    tag: "pilot",
    from: "2026-12-25",
    to: "2026-12-25",
    max: "0",
  };
  const plan = { ...blankPlan, status: "Later", tags: ["Pilot"] };
  assert(matchesFilters(d, plan, f));
  assert(!matchesFilters({ ...d, amount: null }, plan, f));
  assert(matchesFilters({ ...d, amount: null }, plan, blankFilters));
  assert(!matchesFilters({ ...d, category: "Budget" }, plan, f));
  assert(!matchesFilters(d, blankPlan, f));
});
test("invalid local entries and reversed ranges are rejected", () => {
  for (const change of [
    { kind: "filters", value: { ...blankFilters, min: "9", max: "1" } },
    { kind: "filters", value: { ...blankFilters, from: "2026-02-30" } },
    { kind: "plan", value: { ...blankPlan, status: "Won" } },
    { kind: "note", value: " " },
    { kind: "note", value: "x".repeat(1201) },
  ])
    assert.throws(() => validate(change));
});
