import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../lib/store.ts";
import { begin, authorize, access, exchange } from "../lib/oauth.ts";
import { sync } from "../lib/sync.ts";

test("OAuth rejects a different browser, bad codes, replay and expiration", () => {
  const s = {},
    state = begin(s);
  assert.throws(() => authorize(s, state, "wrong"));
  const code = authorize(s, state, state);
  assert.throws(() => exchange(s, state, "bad", state));
  exchange(s, state, code, state);
  assert.throws(() => exchange(s, state, code, state));
  const first = access(s.grant);
  s.grant.expires = 0;
  assert.notEqual(access(s.grant), first);
  const expired = begin(s);
  s.pending.expires = 0;
  assert.throws(() => authorize(s, expired, expired));
});
const deal = (id, owner = "7", stage = "L") => ({
  id,
  properties: {
    hubspot_owner_id: owner,
    dealstage: stage,
    pipeline: "custom",
    dealname: "Example",
    amount: "200",
    closedate: "2026-04-01",
    custom_reason: "Timing",
  },
});
const email = "lee@example.com";
const source = {
  owners: [{ email, id: "7", name: "Lee", archived: false }],
  pipelines: [
    {
      id: "custom",
      label: "Regional",
      stages: [
        { id: "L", metadata: { isClosed: "true", probability: "0" } },
        { id: "W", metadata: { isClosed: "true", probability: "1" } },
      ],
    },
  ],
  search: ({ after }) =>
    after
      ? { results: [deal("2"), deal("1")] }
      : {
          results: [deal("1"), deal("3", "8"), deal("4", "7", "W")],
          paging: { next: { after: "page2" } },
        },
};
test("matches the owner and closed-lost filter across pages and custom stages", () => {
  const rows = sync(source, email, "custom_reason");
  assert.deepEqual(
    rows.map((x) => x.id),
    ["1", "2"],
  );
  assert.equal(rows[0].loss, "Timing");
  assert.throws(() => sync(source, "missing@example.com", "custom_reason"));
  assert.throws(() =>
    sync(
      { ...source, search: () => source.search({}) },
      email,
      "custom_reason",
    ),
  );
});
test("SQLite replaces snapshots, rolls back failures, removes reopened deals and clears settings", () => {
  const db = openStore(":memory:");
  const rows = sync(source, email, "custom_reason");
  db.save({ synced: "today" }, rows);
  db.save({ synced: "today" }, rows);
  assert.throws(() => db.save({}, [rows[0], rows[0]]));
  assert.deepEqual(db.deals(), rows);
  assert.equal(db.read().synced, "today");
  db.save({ synced: "later" }, rows.slice(1));
  assert.equal(db.deals().length, 1);
  db.clear();
  assert.deepEqual(db.deals(), []);
  assert.deepEqual(db.read(), {});
  db.close();
});
