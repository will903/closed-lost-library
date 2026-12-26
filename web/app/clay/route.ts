import { localOrigin } from "../../lib/localOrigin";
import { openStore } from "../../lib/store";
import { eligibleCompanies } from "../../lib/fixture";
import { validateResearch } from "../../lib/clay";

export async function POST(request: Request) {
  if (!localOrigin(request)) return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null);
  const db = openStore();
  try {
    const { grant, settings } = db.read();
    if (!grant || !settings || grant.email !== body?.email)
      return new Response(null, { status: 403 });
    const eligible = new Set(eligibleCompanies(db.deals()).values());
    db.saveResearch(grant.email, validateResearch(body.rows, eligible));
    return Response.json(db.research(grant.email, eligible));
  } catch {
    return new Response(null, { status: 400 });
  } finally {
    db.close();
  }
}
