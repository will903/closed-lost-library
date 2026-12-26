import test from "node:test";
import assert from "node:assert/strict";
import { parseBrief, maxBytes } from "../lib/brief.ts";
test("brief allowlist keeps readable content and drops active elements and attributes", () => {
  const { blocks } = parseBrief(
    "summary.HTML",
    `<html><head><title>Hidden</title></head><body><h1 onclick="bad()">Decision &amp; timing</h1><script>bad()</script><style>bad</style><img src="bad"><svg><text>bad</text></svg><iframe>bad</iframe><p style="bad">Buyer <strong>paused</strong></p><ul><li>Cost</li></ul></body></html>`,
  );
  assert.deepEqual(
    blocks.map((b) => b.kind),
    ["heading", "paragraph", "item"],
  );
  assert.equal(blocks[0].runs[0].text, "Decision & timing");
  assert.ok(blocks[1].runs[1].strong);
  assert.doesNotMatch(JSON.stringify(blocks), /Hidden|bad|onclick|style/);
});
test("brief links require explicit allowed protocols, unsafe links keep labels", () => {
  const links = [
    "https://example.com/",
    "http://example.com/",
    "mailto:ae@example.com",
    "tel:+15550100100",
    "javascript&#58;alert(1)",
    "java&#10;script:bad",
    "data:text/html,bad",
    "//example.com",
    "file:///bad",
    "https://user@example.com",
    "mailto:ae@example.com?bcc=other@example.com",
  ];
  const runs = parseBrief(
    "test.htm",
    links.map((h) => `<a href="${h}">label</a>`).join(""),
  ).blocks[0].runs;
  assert.deepEqual(runs.map((r) => r.href).filter(Boolean), links.slice(0, 4));
  assert.equal(runs.length, links.length);
});
test("brief rejects unsupported files, binary, excessive or empty input and treats text literally", () => {
  for (const [name, raw] of [
    ["a.pdf", "test"],
    ["a.txt", "\0"],
    ["a.txt", " "],
    ["a.html", "<script>bad</script>"],
    ["a.txt", "a".repeat(maxBytes + 1)],
    ["a.html", "<div>".repeat(50) + "deep"],
  ])
    assert.throws(() => parseBrief(name, raw));
  assert.equal(
    parseBrief("a.txt", "<b>text</b>").blocks[0].runs[0].text,
    "<b>text</b>",
  );
});

import { openStore } from "../lib/store.ts";
test("attachments survive sync, isolate users and deals, protect replacements and reset", () => {
  const db = openStore(":memory:");
  try {
    const user = "owner@example.com",
      both = new Set(["a", "b"]);
    const first = {
      ...parseBrief("one.htm", "<p>First</p><script>bad</script>"),
      uploaded: "2026-06-12T00:00:00Z",
    };
    const other = {
      ...parseBrief("two.txt", "Second"),
      uploaded: "2026-06-13T00:00:00Z",
    };
    assert.ok(db.updateBrief(user, "a", null, first));
    assert.ok(db.updateBrief(user, "b", null, other));
    db.save({}, [{ id: "a" }, { id: "b" }]);
    assert.deepEqual(db.briefs(user, new Set(["a"])), {
      a: JSON.parse(JSON.stringify(first)),
    });
    assert.deepEqual(db.briefs("other@example.com", both), {});
    assert.ok(!db.updateBrief(user, "a", null, other));
    assert.ok(db.updateBrief(user, "a", first.uploaded, other));
    assert.ok(!db.updateBrief(user, "a", first.uploaded, null));
    assert.equal(db.briefs(user, both).a.name, "two.txt");
    assert.ok(db.updateBrief(user, "a", other.uploaded, null));
    assert.deepEqual(Object.keys(db.briefs(user, both)), ["b"]);
    db.clear();
    assert.deepEqual(db.briefs(user, both), {});
  } finally {
    db.close();
  }
});
