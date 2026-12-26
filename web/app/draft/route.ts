import { openStore } from "../../lib/store";
import { evidence, checkClaims, preview, type Draft } from "../../lib/drafts";
import { samples } from "../../lib/fixture";
import { codexDraft } from "../../lib/codexDraft";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (
    !origin ||
    new URL(origin).host !== request.headers.get("host") ||
    !["127.0.0.1", "localhost"].includes(new URL(origin).hostname)
  )
    return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null);
  const db = openStore();
  try {
    const { grant, settings } = db.read();
    if (!settings || !grant || grant.email !== body?.email)
      return new Response(null, { status: 403 });
    const row = db.deals().find((d) => d.id === body.id);
    if (!row) return new Response(null, { status: 404 });
    const fixture = samples.get(row.id);
    const records = evidence(
      row,
      fixture &&
        new Date(fixture.date + " UTC").toISOString().slice(0, 10) === row.date
        ? fixture.sample
        : undefined,
    );
    if (body.action === "delete") {
      db.removeDraft(grant.email, row.id);
      return Response.json(null);
    }
    if (JSON.stringify(body.records) !== JSON.stringify(records))
      return new Response(null, { status: 409 });
    if (body.action === "save") {
      const draft: Draft = {
        claims: checkClaims(body.draft.claims, records),
        provider: body.draft.provider === "codex" ? "codex" : "preview",
        edited: !!body.draft.edited,
      };
      db.saveDraft(grant.email, row.id, { draft, records });
      return Response.json(draft);
    }
    if (body.action === "preview")
      return Response.json({
        claims: checkClaims(preview(records), records),
        provider: "preview",
        edited: false,
      });
    if (
      body.action === "codex" &&
      body.consent === true &&
      process.env.CODEX_API_KEY
    )
      return Response.json({
        claims: await codexDraft(records, request.signal),
        provider: "codex",
        edited: false,
      });
    return new Response(null, { status: 400 });
  } catch {
    return new Response(null, { status: 422 });
  } finally {
    db.close();
  }
}
