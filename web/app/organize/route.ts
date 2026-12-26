import { localOrigin } from "../../lib/localOrigin";
import { openStore } from "../../lib/store";
import { eligibleCompanies } from "../../lib/fixture";
import { blankFilters, validate } from "../../lib/organization";

export async function POST(request: Request) {
  if (!localOrigin(request)) return new Response(null, { status: 403 });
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
