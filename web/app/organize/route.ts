import { openStore } from "../../lib/store";
import { eligibleCompanies } from "../../lib/fixture";
import { blankFilters, validate } from "../../lib/organization";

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
    if (!grant || !settings || grant.email !== body?.email)
      return new Response(null, { status: 403 });
    const eligible = eligibleCompanies(db.deals());
    db.organize(grant.email, eligible, validate(body.change));
    return Response.json(db.organization(grant.email, eligible, blankFilters));
  } catch {
    return new Response(null, { status: 400 });
  } finally {
    db.close();
  }
}
