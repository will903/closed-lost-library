import assert from "node:assert/strict";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export async function checkLibrary(context, origin, file, width, captures) {
  const errors = [];
  await context.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === origin)
      return route.continue();
    errors.push("Non-local browser request blocked");
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 500)
      errors.push("Server error on " + new URL(r.url()).pathname);
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const account = (name) =>
    page.locator(".account").filter({ hasText: name }).click();
  const list = async () => {
    if (width === 390) await page.locator(".back").click();
    await page.locator(".search").waitFor();
  };
  const dialog = page.getByRole("dialog");
  const shot = async (name) => {
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "horizontal overflow on " + name,
    );
    if (captures)
      await page.screenshot({
        path: join(captures, width + "-" + name + ".png"),
        animations: "disabled",
      });
  };
  const upload = (target, name, text) =>
    page.locator(target + " input[type=file]").setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(text),
    });
  await page.goto(origin);
  await button("Sign in with HubSpot").waitFor();
  const db = new DatabaseSync(file, { readOnly: true });
  const rows = () =>
    db
      .prepare("SELECT data FROM deals")
      .all()
      .map((row) => JSON.parse(row.data));
  const session = () =>
    JSON.parse(db.prepare("SELECT data FROM settings").get().data);
  try {
    assert.equal(rows().length, 0);
    await click("Sign in with HubSpot");
    await click("Cancel");
    await page.getByText(/Connection canceled/).waitFor();
    assert.equal(rows().length, 0);
    assert.equal(session().pending, undefined);
    await click("Sign in with HubSpot");
    await button("Allow demo access").waitFor();
    const cookie = (await context.cookies()).find((c) => c.name === "flow");
    assert.ok(cookie?.httpOnly && cookie.sameSite === "Lax");
    assert.equal(
      await page.locator("input[name=state]").inputValue(),
      cookie.value,
    );
    const noCookie = await fetch(page.url(), { redirect: "manual" });
    assert.equal(noCookie.status, 200);
    assert.ok(!(await noCookie.text()).includes("Allow demo access"));
    await shot("consent");
    await click("Allow demo access");
    await page
      .locator('[name="reason"]')
      .selectOption(width === 390 ? "loss_category" : "closed_lost_reason");
    assert.equal(session().pending, undefined);
    assert.ok(!(await context.cookies()).some((c) => c.name === "flow"));
    await click("Save and sync deals");
    await page.locator(".account").first().waitFor();
    assert.equal(await page.locator(".account").count(), 8);
    assert.equal(rows().length, 10);
    assert.ok(
      rows().every(
        (r) =>
          !r.id.startsWith("excluded-") && r.categoryOnly === (width === 390),
      ),
    );
    const html = await page.content();
    const blocked = await context.request.post(origin + "/connect", {
      headers: { Origin: "null" },
      form: { action: "clear" },
      maxRedirects: 0,
    });
    assert.equal(blocked.status(), 403);
    assert.equal(rows().length, 10);
    const rejected = await context.request.post(origin + "/organize", {
      headers: { Origin: origin },
      data: {
        email: "other@example.com",
        change: { kind: "note", id: "110", value: "Unrelated note" },
      },
    });
    assert.equal(rejected.status(), 403);
    assert.equal(
      db.prepare("SELECT count(*) n FROM opportunity_notes").get().n,
      0,
    );
    const { grant } = session();
    for (const value of [
      grant.access_token,
      grant.refresh_token,
      "withheld.owen@example.com",
      "+1 555 010 0198",
    ]) {
      assert.ok(
        !html.includes(value) && !JSON.stringify(rows()).includes(value),
        "Unexpected private field",
      );
    }
    await shot("library");

    await page.locator(".search").fill("Priya Raman");
    await account("Harbor Lane");
    const deal = page.getByLabel("Opportunity", { exact: true });
    await deal.waitFor();
    assert.equal(await deal.inputValue(), "100");
    await list();
    await page.locator(".search").fill("");
    await account("Harbor Lane");
    await page.waitForURL("**/?deal=110");
    const synced = session().synced;
    await click("Sync now");
    await page
      .locator("#toast")
      .filter({ hasText: "Library synced" })
      .waitFor();
    assert.ok(session().synced > synced);
    const stamp = new Date(session().synced).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    await page
      .getByText("Contacts last synced " + stamp + ".", { exact: true })
      .waitFor();
    await page.waitForURL("**/?deal=110");
    await page.locator("#card-3").scrollIntoViewIfNeeded();
    await shot("contacts");
    await click("Compare evidence");
    assert.match(await dialog.innerText(), /Ines Halloran/);
    await shot("evidence");
    await click("Mark reviewed");
    await click("Add a note");
    await page.locator("#memo").fill("Review cost clarification separately.");
    await click("Save note");
    await page.locator(".saved .note").first().waitFor();
    await click("Organize account");
    await dialog.locator('[name="status"]').selectOption("Later");
    await dialog.locator('[name="tags"]').fill("Reporting");
    await click("Save changes");
    await dialog.waitFor({ state: "hidden" });

    await click("View deal brief ↓");
    await click("Upload brief");
    await upload(
      ".brief-upload",
      "review.html",
      "<h2>Evaluation notes</h2><p>Weekly reporting review.</p><script>discardedContent()</script>",
    );
    await page.locator(".brief-preview").waitFor();
    await click("Attach brief");
    await button("Replace brief").waitFor();
    assert.ok(
      !db
        .prepare("SELECT data FROM deal_briefs")
        .get()
        .data.includes("discardedContent"),
    );
    await deal.selectOption({ index: 1 });
    await button("Upload brief").waitFor();
    assert.equal(await page.locator(".saved .note").count(), 0);
    await page.goBack();
    await button("Replace brief").waitFor();
    await list();
    await click("Import Clay research");
    await upload(
      "dialog[open]",
      "research.csv",
      "Company,Research\nHarbor Lane Coffee,New seasonal blend\nUnknown,Skip this record",
    );
    await dialog.getByText("1 ready · 1 skipped").waitFor();
    await click("Import 1 row");
    await dialog.waitFor({ state: "hidden" });
    await account("Harbor Lane");
    await click("AI drafting · Off");
    assert.ok(await button("Generate with Codex").isDisabled());
    assert.doesNotMatch(
      await dialog.textContent(),
      /seasonal blend|Weekly reporting review|Review cost clarification/,
    );
    await click("Offline preview");
    await dialog
      .locator(".draft-claim textarea")
      .first()
      .fill("The buyer clarified that cost blocked approval.");
    await click("Save reviewed draft");
    await button("Review draft").waitFor();
    await list();
    await click("Filters");
    await dialog.locator('[name="tag"]').selectOption("Reporting");
    await click("Apply filters");
    await button("Clear filters").waitFor();
    await click("Sync library");
    await page
      .locator("#toast")
      .filter({ hasText: "Library synced" })
      .waitFor();
    await page.reload();
    await button("Clear filters").waitFor();
    assert.equal(await page.locator(".account").count(), 1);
    await account("Harbor Lane");
    await button("Review draft").waitFor();
    await page.locator(".clay-row summary").click();
    await page.getByText("New seasonal blend", { exact: true }).waitFor();
    await page.locator(".saved .note").first().waitFor();
    await page
      .locator(".brief-text")
      .getByText("Weekly reporting review.")
      .waitFor();
    await page
      .locator(".draft-text")
      .getByText("The buyer clarified that cost blocked approval.")
      .first()
      .waitFor();
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await shot("restored");

    await list();
    await click("Clear filters");
    await account("Bluestem Home Goods");
    await click("Retry Gmail");
    await page
      .locator("#toast")
      .filter({ hasText: "Gmail retry complete" })
      .waitFor();
    await page.locator(".page-tools").getByText("View sources").click();
    assert.doesNotMatch(await dialog.innerText(), /Check failed/);
    await page.keyboard.press("Escape");
    await list();
    await click("Refresh selected deals");
    const checks = dialog.getByRole("checkbox");
    assert.equal(await checks.count(), 10);
    for (const box of (await checks.all()).slice(0, 3)) await box.check();
    await dialog.locator("button.primary").click();
    await page
      .locator("#toast")
      .filter({ hasText: "checked · See View sources" })
      .waitFor();
    await page.locator(".tools a").click();
    await page.locator(".setup summary").click();
    await click("Delete local data");
    await button("Sign in with HubSpot").waitFor();
    for (const { name } of db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
      )
      .all()) {
      assert.equal(
        db.prepare('SELECT count(*) AS n FROM "' + name + '"').get().n,
        0,
        name,
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    db.close();
  }
}
