import type { Row } from "../lib/store";
type Person = {
  id: string;
  verifiedId?: string;
  name: string;
  role: string;
  source: string;
  status: string;
  email?: string;
  phone?: string;
};
export type Sample = {
  draftNotes?: {
    id: string;
    date: string;
    text: string;
    section: "Pain points" | "Technology";
  }[];
  missingRoles?: string[];
  need: string;
  pain: string;
  sent: string;
  reply: string;
  platform: string;
  analytics: string;
  messaging?: string;
  other?: string;
  issue: boolean;
  lastSuccess?: string;
  failRefresh?: boolean;
  unread: boolean;
  emailUnchecked?: boolean;
  meetingCheckAvailable?: boolean;
  recovered?: { sent?: string; reply: string };
  people: Person[];
  calls: {
    title: string;
    date: string;
    id?: string;
    participantIds: string[];
    attendees: string[];
    text: string;
    restricted: boolean;
  }[];
  evaluationDate?: string;
  clarifications?: BuyerEvidence[];
  annual?: number;
  conversation?: string;
  later?: string;
  change?: string;
};
export type Synced = Row & {
  records?: import("../lib/drafts").Evidence[];
  company: string;
  sample: Sample;
  checked: string;
};
export type SessionData = {
  notes?: { text: string; date: string }[];
  reviewed?: boolean;
  sources?: Sources;
};
export const month = (d: Row) => d.date.slice(0, 3) + " " + d.date.slice(-4);
export const money = (n: number | null, currency?: string) =>
  n == null || !Number.isFinite(n)
    ? "Amount unavailable"
    : (currency === "USD" ? "$" : "") +
      n.toLocaleString("en-US", { maximumFractionDigits: 12 }) +
      (currency && currency !== "USD" ? " " + currency : "");
export const lossLabel = (d: Synced) =>
  d.categoryOnly ? "Category mapping · Separate written reason" : "Loss note";
export const lossText = (d: Synced) =>
  d.loss?.trim() && d.loss !== d.category
    ? d.loss
    : "No written loss reason available.";

export function groupDeals(rows: Synced[]) {
  const groups = new Map<string, Synced[]>();
  for (const d of rows) {
    const group = groups.get(d.company) ?? [];
    group.push(d);
    groups.set(d.company, group);
  }
  return [...groups.values()].map((group) =>
    group.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
  );
}
export function matchDeals(groups: Synced[][], query: string) {
  const term = query.trim().toLowerCase();
  return groups.flatMap((group) => {
    const match = group.find((d) =>
      [
        d.name,
        d.date,
        Number.isFinite(d.amount) ? String(d.amount) : "",
        month(d),
        money(d.amount, d.currency),
        d.category,
        lossText(d),
        d.pipeline,
        d.sample.need,
        d.sample.pain,
        d.sample.platform,
        d.sample.analytics,
        d.sample.messaging,
        d.sample.other,
        d.sample.later,
        d.sample.conversation,
        ...statements(d).flatMap((item) => [item.summary, item.quote]),
        ...d.sample.people.flatMap((p) => [p.name, p.role, p.email]),
        ...d.sample.calls.map((c) => c.text),
      ]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
    return match ? [match] : [];
  });
}

type BuyerEvidence = {
  dealId: string;
  record: string;
  speaker?: string;
  speakerId?: string;
  period: string;
  fact: string;
  value: string;
  date: string;
  quote: string;
  summary: string;
};
export function statements(d: Synced) {
  return (d.sample.clarifications ?? [])
    .filter((e) => e.dealId === d.id)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}
export function latestBuyerEvidence(sample: Sample) {
  return sample.clarifications?.toSorted(
    (a, b) => Date.parse(b.date) - Date.parse(a.date),
  )[0];
}
export function lossEvidence(d: Synced) {
  const buyer = latestBuyerEvidence({
    ...d.sample,
    clarifications: statements(d).filter(
      (e) => e.fact === "loss" && e.period === d.date,
    ),
  });
  const conflict =
    !!buyer?.value.trim() &&
    !!d.category &&
    d.category !== "Not recorded" &&
    buyer.value.trim().toLowerCase() !== d.category.trim().toLowerCase();
  return { buyer, conflict };
}
export function speaker(d: Synced, e: BuyerEvidence) {
  return (
    e.speaker ||
    d.sample.people.find((p) => e.speakerId && p.id === e.speakerId)?.name ||
    "Speaker unconfirmed"
  );
}

// Resolve verified links before masking. A common address blocks a method,
// but cannot establish identity or transfer a person's other attributes.
export function mergePeople(people: Person[], scope = people) {
  const links = new Map<string, string>();
  function root(id: string): string {
    while (links.has(id)) id = links.get(id)!;
    return id;
  }
  for (const p of scope)
    if (p.verifiedId) {
      const left = root(p.id),
        right = root(p.verifiedId);
      if (left !== right) links.set(left, right);
    }
  const key = (p: Person) => root(p.id);
  const methods = (p: Person) =>
    [
      p.email?.trim().toLowerCase(),
      p.phone?.replace(/\D/g, "").slice(-10),
    ].filter(Boolean);
  const blocked = new Set<string | undefined>(),
    restrictions = new Map<string, string>();
  const rank = (status: string) =>
    /do not contact/i.test(status)
      ? 3
      : /disput|restrict/i.test(status)
        ? 2
        : 1;
  for (const p of scope)
    if (p.status) {
      const prior = restrictions.get(key(p));
      if (!prior || rank(p.status) > rank(prior))
        restrictions.set(key(p), p.status);
    }
  for (const p of scope)
    if (restrictions.has(key(p)))
      for (const method of methods(p)) blocked.add(method);
  const unique = new Map<string, Person>();
  for (const p of people) {
    const status =
      restrictions.get(key(p)) ||
      (methods(p).some((m) => blocked.has(m))
        ? "Restricted contact details"
        : "");
    const safe: Person = {
      id: p.id,
      name: p.name,
      source: p.source,
      role: p.role,
      status,
    };
    if (!status) {
      safe.email = p.email;
      safe.phone = p.phone;
    }
    unique.set(key(p), safe);
  }
  return [...unique.values()];
}

type Status =
  "Not checked" | "Check failed" | "Unavailable" | "None found" | "Matched";
type Result = {
  status: Status;
  attempt?: string;
  success?: string;
  sent?: string;
  reply?: string;
};
type Sources = { gmail: Result; gong: Result; crm: string };
const initialTime = "Dec 24, 9:15 AM";
function completed(status: "None found" | "Matched", time: string): Result {
  return { status, attempt: time, success: time };
}
export function sourceResults(d: Synced, state: SessionData): Sources {
  if (state.sources) return state.sources;
  const s = d.sample;
  const unchecked: Result = { status: "Not checked" };
  const empty = s.sent === "None found" && s.reply === "None found";
  const dated = [s.sent, s.reply].some((v) => Number.isFinite(Date.parse(v)));
  const gmail: Result =
    (s.emailUnchecked ?? s.unread)
      ? unchecked
      : s.issue
        ? {
            status: "Check failed",
            attempt: initialTime,
            sent: s.sent,
            reply: s.reply,
            success: s.lastSuccess,
          }
        : empty || dated
          ? {
              ...completed(empty ? "None found" : "Matched", initialTime),
              sent: s.sent,
              reply: s.reply,
            }
          : { status: "Unavailable" };
  return {
    gmail,
    gong: s.unread
      ? unchecked
      : completed(s.calls.length ? "Matched" : "None found", initialTime),
    crm: initialTime,
  };
}
export function refreshSources(
  d: Synced,
  state: SessionData,
  time: string,
  retry = false,
): Sources {
  const prior = sourceResults(d, state),
    s = d.sample;
  const result = s.recovered;
  let gmail: Result;
  if (s.failRefresh)
    gmail = { ...prior.gmail, status: "Check failed", attempt: time };
  else if (result) {
    const sent = result.sent ?? prior.gmail.sent;
    const matched = [sent, result.reply].some(
      (v) => v && Number.isFinite(Date.parse(v)),
    );
    gmail =
      matched || (sent === "None found" && result.reply === "None found")
        ? {
            ...completed(matched ? "Matched" : "None found", time),
            sent,
            reply: result.reply,
          }
        : { ...prior.gmail, status: "Unavailable", attempt: time };
  } else if (
    prior.gmail.status === "Matched" ||
    prior.gmail.status === "None found"
  )
    gmail = { ...prior.gmail, attempt: time, success: time };
  else gmail = { ...prior.gmail, status: "Unavailable", attempt: time };
  if (retry) return { ...prior, gmail };
  const gong: Result =
    s.unread && !s.meetingCheckAvailable
      ? { ...prior.gong, status: "Unavailable", attempt: time }
      : completed(s.calls.length ? "Matched" : "None found", time);
  return { gmail, gong, crm: time };
}
export function coverage(r: Result) {
  return [
    r.status,
    r.attempt,
    r.success && r.success !== r.attempt
      ? "Last successful check " + r.success
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
