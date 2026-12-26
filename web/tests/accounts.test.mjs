import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { groupDeals, matchDeals, mergePeople } from "../app/accounts.ts";
import { sync } from "../lib/sync.ts";
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(
      specifier === "./opportunities" ? specifier + ".ts" : specifier,
      context,
    );
  },
});
const { accounts } = await import("../lib/opportunities.ts");
const { fictionalCRM } = await import("../lib/fixture.ts");
hooks.deregister();
test("eligible CRM rows reconcile with distinct companies and newest evaluations", () => {
  const source = fictionalCRM("demo");
  const rows = sync(source, source.owners[0].email, "closed_lost_reason");
  assert.equal(rows.length, 10);
  assert.deepEqual(
    rows.map((d) => d.id).sort(),
    accounts.map((d) => d.id).sort(),
  );
  const groups = groupDeals(accounts);
  assert.equal(groups.length, 8);
  assert.deepEqual(
    groups[0].map((d) => [d.date, d.amount, d.category]),
    [
      ["Jun 10, 2026", 52000, "Timing"],
      ["Oct 17, 2025", 36000, "Competition"],
      ["Apr 15, 2025", 48000, "Budget"],
    ],
  );
  assert.equal(matchDeals(groups, "priya raman")[0].id, "100");
  assert.equal(matchDeals(groups, "Shopify")[0].id, "110");
  assert.equal(
    groupDeals([accounts[0], { ...accounts[0], company: "another" }]).length,
    2,
  );
});
test("contact restrictions survive duplicate sources in either order", () => {
  const person = {
    id: "sample",
    name: "Sample",
    email: "sample@example.com",
    status: "",
  };
  const restricted = { ...person, status: "Do not contact" };
  for (const pair of [
    [person, restricted],
    [restricted, person],
  ]) {
    const merged = mergePeople(pair);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].email, undefined);
  }
});
test("search includes messaging tools and direct statements use event dates", async () => {
  const { latestBuyerEvidence } = await import("../app/accounts.ts");
  assert.equal(matchDeals(groupDeals(accounts), "Klaviyo")[0].id, "110");
  const sample = accounts[0].sample;
  const earlier = { ...sample.clarifications[0], date: "Jun 1, 2026" };
  assert.equal(
    latestBuyerEvidence({
      ...sample,
      clarifications: [earlier, ...sample.clarifications],
    }).date,
    "Jun 18, 2026",
  );
});
