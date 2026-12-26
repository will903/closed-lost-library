import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { openStore } from "../lib/store.ts";
import { sync } from "../lib/sync.ts";
const load = createRequire(import.meta.url);
for (const ext of [".ts", ".tsx"])
  load.extensions[ext] = (mod, file) =>
    mod._compile(
      ts.transpileModule(readFileSync(file, "utf8"), {
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2023,
        },
      }).outputText,
      file,
    );
const { accounts } = load("../lib/opportunities");
const { mergePeople, matchDeals, money, refreshSources, sourceResults } =
  load("../app/accounts");
const { fictionalCRM } = load("../lib/fixture");
const Detail = load("../app/AccountDetail").default,
  Dialog = load("../app/ReviewDialog").default;
const deal = (i) => structuredClone(accounts[i]);
function render(d, panel, state = {}) {
  return renderToStaticMarkup(
    createElement(panel ? Dialog : Detail, {
      d,
      choices: [d],
      all: [d],
      position: 1,
      total: 1,
      state,
      panel,
    }),
  );
}
test("buyer originals stay scoped and ordered independently of people", () => {
  const june = deal(0);
  june.sample.people.reverse();
  assert.match(render(june, "compare"), /Buyer clarification · Ines Halloran/);
  const statement = june.sample.clarifications[0];
  june.sample.clarifications.push({
    ...statement,
    record: "prior",
    date: "Jun 12, 2026",
    quote: "Earlier account",
  });
  assert.match(render(june, "compare", { reviewed: true }), /Earlier account/);
  assert.match(render(june, "compare", { reviewed: true }), /Reviewed locally/);
  const oct = deal(1);
  oct.sample.clarifications = [
    statement,
    {
      dealId: oct.id,
      period: oct.date,
      fact: "loss",
      record: "renewal",
      date: "Oct 16, 2025",
      quote: "We renewed with the agency.",
      summary: "Agency renewal confirmed.",
      value: "Competition",
    },
  ];
  const html = render(oct) + render(oct, "compare");
  assert.match(html, /Speaker unconfirmed/);
  assert.doesNotMatch(
    html,
    /Needs review|pricing decision|Funding decision|restart date|CFO|Mark reviewed/,
  );
});
test("sparse components retain independent facts", () => {
  const j = deal(3);
  j.sample.platform = "Known platform";
  assert.match(render(j), /Known platform/);
  const d = deal(0);
  d.sample.people = [];
  assert.match(render(d), /Budget review/);
  assert.match(render(d, "compare"), /Ines Halloran/);
});
test("identifiers, verified aliases and blocked methods are independent", () => {
  const a = {
    id: "1",
    name: "Sam",
    email: "blocked@example.com",
    phone: "+1 555 010 0111",
    status: "Do not contact",
  };
  const b = {
    id: "2",
    name: "Samuel",
    email: "BLOCKED@example.com",
    phone: "15550100111",
    status: "",
  };
  for (const pair of [
    [a, b],
    [b, a],
  ]) {
    const people = mergePeople(pair);
    assert.equal(people.length, 2);
    const d = deal(0);
    d.sample.people = people;
    assert.doesNotMatch(
      JSON.stringify(d) + render(d),
      /blocked@example|010 0111|15550100111/i,
    );
    assert.equal(matchDeals([[d]], "blocked@example").length, 0);
    const aliases = mergePeople(
      pair.map((p) => ({
        ...p,
        verifiedId: "link",
        status: p.status || "Unverified email",
      })),
    );
    assert.equal(aliases.length, 1);
    assert.equal(aliases[0].status, "Do not contact");
  }
  assert.equal(
    mergePeople([a, { ...b, name: "Sam", email: "other@example.com" }]).length,
    2,
  );
});
const crm = fictionalCRM("demo");
function rows(reason, patch = {}) {
  return sync(
    {
      ...crm,
      search(f) {
        const page = structuredClone(crm.search(f));
        for (const row of page.results) Object.assign(row.properties, patch);
        return page;
      },
    },
    crm.owners[0].email,
    reason,
  );
}
test("amount round trip and actual display preserve unknown vs zero", () => {
  const db = openStore(":memory:");
  try {
    for (const value of ["", " ", undefined, "bad", "Infinity", "0", "12.50"]) {
      const list = rows("closed_lost_reason", { amount: value });
      db.save({}, list);
      const amount = db.deals()[0].amount;
      assert.equal(amount, value === "0" ? 0 : value === "12.50" ? 12.5 : null);
      const d = { ...deal(0), amount };
      if (amount === null) {
        assert.equal(money(amount), "Amount unavailable");
        assert.match(render(d, "batch"), /Amount unavailable/);
        assert.match(render(d), /Amount unavailable/);
        assert.doesNotMatch(render(d), /Amount unavailable USD|NaN/);
        assert.equal(matchDeals([[d]], "null").length, 0);
      } else assert.match(render(d), /\$/);
    }
  } finally {
    db.close();
  }
});
test("category mapping never substitutes for narrative", () => {
  for (const reason of ["loss_category", "closed_lost_reason"]) {
    const list = rows(reason);
    assert.equal(list.length, 10);
    for (const r of list)
      assert.equal(r.loss, accounts.find((a) => a.id === r.id).loss);
    const r = rows(reason, { closed_lost_reason: "" }).find(
      (r) => r.id === "110",
    );
    for (const panel of [undefined, "compare"])
      assert.match(
        render({ ...deal(0), ...r }, panel),
        /No written loss reason/,
      );
  }
});
test("timestamps cannot create matches", () => {
  const d = deal(7);
  const state = { gmail: "now", updated: "now" };
  assert.match(render(d, undefined, state), /Not checked/);
  assert.doesNotMatch(render(d, "sources", state), /Matched correspondence/);
});
test("source coverage, retained data and retry scope", () => {
  const d = deal(5),
    empty = deal(3),
    unavailable = deal(7);
  assert.equal(sourceResults(empty, {}).gmail.status, "None found");
  assert.equal(sourceResults(d, {}).gmail.status, "Check failed");
  const prior = sourceResults(d, {});
  const sources = refreshSources(d, {}, "first", true);
  assert.deepEqual(sources.gong, prior.gong);
  assert.equal(sources.crm, prior.crm);
  assert.equal(sources.gmail.status, "Matched");
  assert.match(render(d, undefined, { sources }), /May 25, 2026/);
  d.sample.failRefresh = true;
  const failure = refreshSources(d, { sources }, "second");
  assert.equal(failure.gmail.success, "first");
  assert.match(render(d, undefined, { sources: failure }), /May 25, 2026/);
  assert.match(
    render(d, "sources", { sources: failure }),
    /Last successful check first/,
  );
  delete unavailable.sample.recovered;
  const fallback = { sources: refreshSources(unavailable, {}, "attempt") };
  assert.match(render(unavailable, undefined, fallback), /Unavailable/);
  assert.doesNotMatch(
    render(unavailable, "sources", fallback),
    /Matched correspondence/,
  );
});
test("only comparable totals support a change in value", () => {
  const d = { ...deal(0), currency: "USD" },
    other = { ...deal(1), currency: "USD" };
  const html = () =>
    renderToStaticMarkup(
      createElement(Detail, {
        d,
        choices: [d, other],
        position: 1,
        total: 1,
        state: {},
      }),
    );
  assert.match(html(), /increased by \$16,000/);
  other.currency = "CAD";
  assert.doesNotMatch(html(), /increased by/);
  other.currency = "USD";
  d.amount = null;
  assert.doesNotMatch(html(), /increased by/);
  assert.match(html(), /Amount unavailable · Timing/);
});
test("server contact projection strips restricted fixture values before serialization", () => {
  const june = deal(0);
  assert.match(JSON.stringify(june), /withheld.owen/);
  june.sample.people = mergePeople(
    june.sample.people,
    accounts.flatMap((d) => d.sample.people),
  );
  assert.doesNotMatch(
    JSON.stringify(june) + render(june),
    /withheld.owen|disputed.theo|555 010 0198/,
  );
});
const { projectActivity } = load("../lib/activity");
const { associations } = load("../lib/fixture");
const preferences = {
  roles: ["CMO", "CEO", "Marketing Director"],
  blocked: "do_not_contact",
};
test("activity uses eligible deals, the latest email in each direction and only confirmed meetings", () => {
  const june = associations("110"),
    april = associations("100");
  june.emails.push(
    ...april.emails,
    { dealId: "100", timestamp: Date.UTC(2027, 1, 1), direction: "reply" },
    { dealId: "110", timestamp: Date.UTC(2026, 5, 20), direction: "sent" },
  );
  june.meetings.push(...april.meetings, june.meetings[0], {
    ...june.meetings[0],
    id: "tentative",
    confirmed: false,
  });
  const result = projectActivity([june, april], preferences);
  assert.equal(result.get("110").sent, "Jun 20, 2026");
  assert.equal(result.get("110").reply, "Jun 18, 2026");
  assert.equal(result.get("110").calls.length, 3);
  assert.equal(result.get("100").calls.length, 1);
  assert.deepEqual(result.get("110").missingRoles, [
    "CMO",
    "Marketing Director",
  ]);
});
test("a completed empty meeting and email history still renders the whole account", () => {
  const d = deal(3);
  Object.assign(
    d.sample,
    projectActivity([associations(d.id)], preferences).get(d.id),
  );
  const html = render(d);
  assert.match(html, /No matching meetings/);
  assert.match(html, /Mira Ellis/);
  assert.match(html, /Last outreach · None found/);
  assert.match(html, /Shopify/);
  assert.deepEqual(d.sample.missingRoles, ["CMO", "CEO"]);
});
test("custom restrictions and standard opt-outs apply before serialization", () => {
  const r = associations("110");
  r.dealContacts[0].properties = { do_not_contact: true };
  r.dealContacts[1].properties = { hs_email_optout: true };
  const safe = projectActivity([r], preferences).get(r.dealId);
  assert.equal(safe.people.length, 4);
  assert.doesNotMatch(JSON.stringify(safe), /@example.com|555 010/);
});
test("eligible deal snapshots retain sanitized activity, replace stale records and clear on disconnect", () => {
  const { attachActivity } = load("../lib/activity");
  const db = openStore(":memory:");
  try {
    const eligible = rows("closed_lost_reason");
    const snapshots = attachActivity(eligible, preferences, associations);
    assert.equal(snapshots.length, 10);
    db.save({}, snapshots);
    const saved = db.deals();
    assert.doesNotMatch(
      JSON.stringify(saved),
      /withheld.owen|disputed.theo|555 010 0198/,
    );
    const june = saved.find((row) => row.id === "110");
    assert.equal(june.activity.sent, "Jun 12, 2026");
    assert.equal(june.activity.reply, "Jun 18, 2026");
    assert.equal(june.activity.people.length, 4);
    assert.equal(june.activity.calls.length, 3);
    assert.deepEqual(saved.find((row) => row.id === "101").activity.calls, []);
    assert.throws(() =>
      attachActivity([june], preferences, () => associations("100")),
    );
    db.save(
      {},
      attachActivity([june], preferences, (id) => ({
        ...associations(id),
        meetings: [],
      })),
    );
    assert.equal(db.deals().length, 1);
    assert.deepEqual(db.deals()[0].activity.calls, []);
    db.clear();
    assert.deepEqual(db.deals(), []);
  } finally {
    db.close();
  }
});
const { evidence, preview, checkClaims } = load("../lib/drafts");
function recordsFor(id) {
  const row = rows("closed_lost_reason").find((d) => d.id === id);
  row.activity = projectActivity([associations(id)], preferences).get(id);
  return evidence(row, accounts.find((d) => d.id === id).sample);
}
test("draft records are dated, scoped and exclude restricted meetings and contact data", () => {
  const june = recordsFor("110"),
    oct = recordsFor("109");
  assert.match(JSON.stringify(june), /Ines Halloran/);
  assert.doesNotMatch(
    JSON.stringify(june),
    /Reporting demo|@example|555 010|Oct 16/,
  );
  assert.doesNotMatch(JSON.stringify(oct), /CFO|Jun 18/);
  assert(
    june.every(
      (r) => r.id.startsWith("110/") && Number.isFinite(Date.parse(r.date)),
    ),
  );
  const claims = checkClaims(preview(june), june);
  assert.equal(claims[0].section, "Outcome");
  assert.match(claims[0].text, /CFO/);
  assert.match(claims[1].text, /warehouse/);
  assert.deepEqual(
    [...new Set(claims.map((c) => c.section))],
    ["Outcome", "Pain points", "Technology"],
  );
  assert.throws(() => checkClaims(claims, oct));
  assert.throws(() => checkClaims([{ ...claims[0], source: "" }], june));
  assert.throws(() =>
    checkClaims([{ ...claims[0], section: "Technology" }], june),
  );
  assert.throws(() => checkClaims([{ ...claims[0], text: " " }], june));
  assert.deepEqual(
    preview(recordsFor("101")).map((c) => c.section),
    ["Outcome"],
  );
});
test("reviewed drafts survive sync, remain isolated and are erased on disconnect", () => {
  const db = openStore(":memory:");
  try {
    const records = recordsFor("110");
    const value = {
      records,
      draft: { provider: "preview", claims: preview(records), edited: true },
    };
    db.saveDraft("one@example.com", "110", value);
    db.save({}, rows("closed_lost_reason"));
    assert.deepEqual(db.draft("one@example.com", "110"), value);
    assert.equal(db.draft("two@example.com", "110"), undefined);
    assert.equal(db.draft("one@example.com", "109"), undefined);
    db.removeDraft("one@example.com", "110");
    assert.equal(db.draft("one@example.com", "110"), undefined);
    db.saveDraft("one@example.com", "110", value);
    db.clear();
    assert.equal(db.draft("one@example.com", "110"), undefined);
  } finally {
    db.close();
  }
});
