import { demoOwner } from "../../../lib/fixture";
import { NextRequest, NextResponse } from "next/server";
import { openStore } from "../../../lib/store";
import { exchange } from "../../../lib/oauth";
export function GET(req: NextRequest) {
  const db = openStore();
  const { searchParams } = req.nextUrl;
  let path = "/?error=auth";
  try {
    const session = db.read();
    exchange(
      session,
      searchParams.get("state") ?? "",
      searchParams.get("code") ?? "",
      req.cookies.get("flow")?.value,
      demoOwner.email,
    );
    db.save(session);
    path = "/?setup=1";
  } catch {
    /* Never include the code or credentials in an error response. */
  } finally {
    db.close();
  }
  const response = new NextResponse(null, {
    status: 303,
    headers: {
      Location: path,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
  response.cookies.delete("flow");
  return response;
}
