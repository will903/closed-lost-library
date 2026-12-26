import { randomUUID } from "node:crypto";
import type { Session, Grant } from "./store";

export const scopes = [
  "crm.objects.deals.read",
  "crm.objects.contacts.read",
  "crm.objects.companies.read",
  "crm.objects.owners.read",
  "crm.schemas.deals.read",
];
export function begin(session: Session) {
  const state = randomUUID();
  session.pending = { state, expires: Date.now() + 600000 };
  return state;
}
export function validate(session: Session, state: string, cookie?: string) {
  const pending = session.pending;
  if (
    !pending ||
    pending.state !== state ||
    state !== cookie ||
    pending.expires <= Date.now()
  )
    throw Error("Invalid authorization request");
  return pending;
}
// This provider issues fictional codes and credentials only. No shared client secret.
export function authorize(session: Session, state: string, cookie?: string) {
  const pending = validate(session, state, cookie);
  pending.code = randomUUID();
  return pending.code;
}
export function exchange(
  session: Session,
  state: string,
  code: string,
  cookie?: string,
) {
  const pending = validate(session, state, cookie);
  if (!code || code !== pending.code) throw Error("Invalid authorization code");
  delete session.pending;
  session.grant = {
    email: "sam.ortega@example.com",
    access_token: randomUUID(),
    refresh_token: randomUUID(),
    expires: Date.now() + 1800000,
  };
}
export function access(grant: Grant) {
  if (!grant.refresh_token) throw Error("Reconnect");
  if (grant.expires < Date.now() + 30000) {
    grant.access_token = randomUUID();
    grant.expires = Date.now() + 1800000;
  }
  return grant.access_token;
}
