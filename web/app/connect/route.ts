import { localOrigin } from "../../lib/localOrigin";
import { attachActivity } from "../../lib/activity";
import { NextRequest, NextResponse } from "next/server";
import { openStore } from "../../lib/store";
import { access, authorize, begin, validate } from "../../lib/oauth";
import {
  associations,
  blocks,
  reasons,
  roles,
  fictionalCRM,
} from "../../lib/fixture";
import { sync } from "../../lib/sync";
export async function POST(req: NextRequest) {
  const origin = localOrigin(req);
  if (!origin) return new Response(null, { status: 403 });
  const redirect = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin), 303);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  };
  const data = await req.formData().catch(() => null);
  if (!data) return new Response(null, { status: 400 });
  const action = data.get("action");
  const db = openStore();
  try {
    const session = db.read();
    if (action === "clear") {
      db.clear();
      const response = redirect("/");
      response.cookies.delete("flow");
      return response;
    }
    if (action === "start" && !session.grant) {
      const state = begin(session);
      db.save(session);
      const response = redirect("/?consent=" + state);
      response.cookies.set("flow", state, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 600,
      });
      return response;
    }
    if (action === "allow" || action === "deny") {
      const state = String(data.get("state")),
        cookie = req.cookies.get("flow")?.value;
      validate(session, state, cookie);
      if (action === "deny") {
        delete session.pending;
        db.save(session);
        const response = redirect("/?error=denied");
        response.cookies.delete("flow");
        return response;
      }
      const code = authorize(session, state, cookie);
      db.save(session);
      return redirect(
        "/oauth/callback?" + new URLSearchParams({ state, code }),
      );
    }
    if (!session.grant) return redirect("/?error=auth");
    if (action === "setup") {
      const reason = String(data.get("reason")),
        blocked = String(data.get("blocked"));
      if (!Object.hasOwn(reasons, reason) || !Object.hasOwn(blocks, blocked))
        return redirect("/?error=settings&setup=1");
      session.settings = {
        reason,
        blocked,
        roles: roles.filter((role) => data.getAll("roles").includes(role)),
      };
    } else if (action !== "sync") return new Response(null, { status: 400 });
    if (!session.settings) return redirect("/?setup=1");
    const rows = sync(
      fictionalCRM(access(session.grant)),
      session.grant.email,
      session.settings.reason,
    );
    session.synced = new Date().toISOString();
    db.save(session, attachActivity(rows, session.settings, associations));
    const id = data.get("deal");
    return redirect(id && rows.some((r) => r.id === id) ? "/?deal=" + id : "/");
  } catch {
    return redirect("/?error=failed");
  } finally {
    db.close();
  }
}
