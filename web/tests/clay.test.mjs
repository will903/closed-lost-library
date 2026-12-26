import test from "node:test";
import assert from "node:assert/strict";
import { readCsv, matchCompany, validateResearch } from "../lib/clay.ts";
test("CSV preserves quoted commas, line breaks and rejects ambiguous headers or broken rows", () => {
  assert.deepEqual(
    readCsv('\ufeffCompany,Research\r\nA,"One, two\nthree"').rows,
    [["A", "One, two\nthree"]],
  );
  for (const invalid of [
    "a,A\nx,y",
    "a,b\nx",
    'a,b\nx,"oops',
    "a,b\n" + "x,y\n".repeat(201),
  ])
    assert.throws(() => readCsv(invalid));
});
test("Repeated opportunities match once and namesakes require review", () => {
  const a = { name: "Harbor Lane", company: "1" };
  assert.equal(matchCompany(" harbor  LANE ", [a, a]), "1");
  assert.equal(matchCompany("Harbor Lane", [a, { ...a, company: "2" }]), "");
  assert.equal(matchCompany("Harbor", [a]), "");
});
test("Only eligible companies and bounded research are accepted", () => {
  const row = {
    source: "demo.csv",
    field: "Research",
    text: "Sample",
    company: "1",
  };
  for (const bad of [
    { company: "2" },
    { text: " " },
    { text: "x".repeat(4001) },
  ])
    assert.throws(() =>
      validateResearch([row, { ...row, ...bad }], new Set(["1"])),
    );
});

import { openStore } from "../lib/store.ts";
test("Clay research survives sync and respects user, eligibility and reset", () => {
  const db = openStore(":memory:");
  try {
    const user = "ae@example.com",
      eligible = new Set(["a"]);
    const items = validateResearch(
      [{ company: "a", text: "Sample", source: "demo.csv", field: "Research" }],
      eligible,
    );
    db.saveResearch(user, items);
    db.save({}, [{ id: "other" }]);
    assert.deepEqual(db.research(user, eligible), { a: items });
    assert.deepEqual(db.research("other@example.com", eligible), {});
    assert.deepEqual(db.research(user, new Set(["b"])), {});
    db.clear();
    assert.deepEqual(db.research(user, eligible), {});
  } finally {
    db.close();
  }
});
