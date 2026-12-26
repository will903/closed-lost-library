import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../lib/store.ts";
import { begin, authorize, access, exchange } from "../lib/oauth.ts";
import { localOrigin } from "../lib/localOrigin.ts";
import { sync } from "../lib/sync.ts";

test("OAuth rejects a different browser, bad codes, replay and expiration", () => {
  const s = {},
    state = begin(s);
  assert.throws(() => authorize(s, state, "wrong"));
  const code = authorize(s, state, state);
  assert.throws(() => exchange(s, state, "bad", state, email));
  exchange(s, state, code, state, email);
  assert.throws(() => exchange(s, state, code, state, email));
  assert.equal(s.grant.email, email);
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

test("a lost stage must be explicitly closed at zero in the deal's own pipeline", () => {
  const shared = {
    ...source,
    pipelines: [
      ...source.pipelines,
      {
        id: "second",
        label: "Second",
        stages: [
          { id: "L", metadata: { isClosed: "true", probability: "1" } },
          { id: "pending", metadata: { isClosed: "true", probability: " " } },
          { id: "closed", metadata: { isClosed: "true", probability: "0.00" } },
        ],
      },
    ],
    search: () => ({
      results: ["L", "pending", "closed"].map((stage) => {
        const row = deal(stage, "7", stage);
        row.properties.pipeline = "second";
        return row;
      }),
    }),
  };
  assert.deepEqual(
    sync(shared, email, "custom_reason").map((d) => d.id),
    ["closed"],
  );
});

test("incomplete or changing search results cannot replace the previous snapshot", () => {
  const db = openStore(":memory:");
  try {
    db.save({ synced: "original" }, sync(source, email, "custom_reason"));
    for (const search of [
      () => ({ results: [deal("1")], total: 2 }),
      () => ({ results: [], total: 10001 }),
      () => ({ results: [], paging: { next: { after: "" } } }),
      ({ after }) =>
        after
          ? { results: [deal("2")], total: 3 }
          : {
              results: [deal("1")],
              total: 2,
              paging: { next: { after: "2" } },
            },
      () => ({
        results: [
          {
            ...deal("1"),
            properties: { ...deal("1").properties, closedate: "not a date" },
          },
        ],
      }),
    ]) {
      assert.throws(() =>
        db.save(
          { synced: "partial" },
          sync({ ...source, search }, email, "custom_reason"),
        ),
      );
      assert.equal(db.read().synced, "original");
      assert.equal(db.deals().length, 2);
    }
  } finally {
    db.close();
  }
});

test("simulated authorization is single-use and access fails closed on invalid grants", () => {
  const session = {};
  const first = begin(session);
  const state = begin(session);
  assert.throws(() => authorize(session, first, first));
  const code = authorize(session, state, state);
  assert.throws(() => authorize(session, state, state));
  exchange(session, state, code, state, email);
  const token = access(session.grant);
  assert.equal(access(session.grant), token);
  for (const change of [
    { expires: NaN },
    { refresh_token: "" },
    { access_token: "" },
  ])
    assert.throws(() => access({ ...session.grant, ...change }));
});

test("local mutations require a matching loopback origin and port", () => {
  const origin = "http://127.0.0.1:3000";
  const check = (value) =>
    localOrigin(
      new Request(origin, {
        headers: {
          host: "127.0.0.1:3000",
          ...(value ? { origin: value } : {}),
        },
      }),
    );
  assert.equal(check(origin), origin);
  for (const value of [
    undefined,
    "null",
    "http://localhost:3000",
    "http://127.0.0.1:3001",
    "https://example.com",
    origin + "/extra",
  ])
    assert.equal(check(value), null);
});

test("only one active owner can authorize a search, and an empty search can clear stale deals", () => {
  const active = source.owners[0];
  let searches = 0;
  function run(owners) {
    return sync(
      {
        ...source,
        owners,
        search: ({ owner, stages, limit }) => {
          searches++;
          assert.equal(owner, active.id);
          assert.deepEqual(stages, ["L"]);
          assert.equal(limit, 200);
          return { total: 0, results: [] };
        },
      },
      email.toUpperCase(),
      "custom_reason",
    );
  }
  assert.throws(() => run([{ ...active, archived: true }]));
  assert.throws(() => run([active, { ...active, id: "other" }]));
  assert.equal(searches, 0);
  assert.deepEqual(run([active, { ...active, archived: true }]), []);
  assert.equal(searches, 1);
});
