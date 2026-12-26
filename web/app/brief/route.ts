import { localOrigin } from "../../lib/localOrigin";
import { openStore } from "../../lib/store";
import { parseBrief } from "../../lib/brief";

export async function POST(request: Request) {
  if (!localOrigin(request)) return new Response(null, { status: 403 });
  // Allow JSON escaping of a 250 KB file. Require a bounded request.
  const size = Number(request.headers.get("content-length"));
  if (!size || size > 1_510_000) return new Response(null, { status: 413 });
  const body = await request.json().catch(() => null);
  const db = openStore();
  try {
    const { grant, settings } = db.read();
    if (
      !grant ||
      !settings ||
      body?.email !== grant.email ||
      !db.deals().some((row) => row.id === body.deal)
    )
      return new Response(null, { status: 403 });
    const { deal, action, previous } = body;
    if (action !== "attach" && action !== "remove")
      return new Response(null, { status: 400 });
    const value =
      action === "attach"
        ? {
            ...parseBrief(body.name, body.raw),
            uploaded: new Date().toISOString(),
          }
        : null;
    if (!db.updateBrief(grant.email, deal, previous, value))
      return new Response(null, { status: 409 });
    return Response.json(value);
  } catch {
    return new Response(null, { status: 400 });
  } finally {
    db.close();
  }
}
