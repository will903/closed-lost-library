import { accounts } from "./opportunities";
import type { Source } from "./sync";
export const demoOwner = {
  id: "42",
  name: "Sam Ortega",
  email: "sam.ortega@example.com",
  archived: false,
};
export const reasons = {
  closed_lost_reason: "Closed lost reason",
  loss_category: "Loss category",
};
export const blocks = {
  do_not_contact: "Do not contact",
  hs_email_optout: "Unsubscribed from all email",
};
export const roles = [
  "CEO",
  "CMO",
  "VP Marketing",
  "Head of Marketing",
  "Marketing Director",
];
export const samples = new Map(
  accounts.map((account) => [account.id, account]),
);
export function fictionalCRM(token: string): Source {
  if (!token) throw Error("Missing access token");
  const deals = [...accounts, accounts[0], accounts[1]].map((a, i) => ({
    id: i < accounts.length ? a.id : "excluded-" + i,
    properties: {
      dealname: a.name,
      closedate: new Date(a.date + " UTC").toISOString().slice(0, 10),
      amount: a.amount == null ? "" : String(a.amount),
      deal_currency_code: "USD",
      hubspot_owner_id: i === accounts.length ? "other" : demoOwner.id,
      pipeline: "sales",
      dealstage: i > accounts.length ? "won" : "lost",
      category: a.category,
      closed_lost_reason: a.loss,
      loss_category: a.category,
    },
  }));
  return {
    owners: [{ ...demoOwner }],
    pipelines: [
      {
        id: "sales",
        label: "New Business",
        stages: [
          { id: "lost", metadata: { isClosed: "true", probability: "0" } },
          { id: "won", metadata: { isClosed: "true", probability: "1" } },
        ],
      },
    ],
    search({ owner, stages, after, limit }) {
      const matching = deals.filter(
        (d) =>
          d.properties.hubspot_owner_id === owner &&
          stages.includes(d.properties.dealstage),
      );
      const start = Number(after ?? 0),
        end = start + Math.min(3, limit);
      return {
        total: matching.length,
        results: matching.slice(start, end),
        paging:
          end < matching.length ? { next: { after: String(end) } } : undefined,
      };
    },
  };
}

// Local read-only association responses, scoped to an eligible opportunity.
export function associations(id: string): import("./activity").Associations {
  const sample = samples.get(id)?.sample;
  if (!sample) throw Error("Unknown simulated opportunity");
  const meetings = sample.calls.map((call, index) => ({
    ...call,
    id: id + "-meeting-" + index,
    dealId: id,
    confirmed: true,
  }));
  const contacts = sample.people.map((person) => ({
    ...person,
    properties: {
      do_not_contact: person.status === "Do not contact",
      hs_email_optout: false,
    },
  }));
  const involved = (p: (typeof contacts)[number]) =>
    meetings.some((m) => m.participantIds.includes(p.id));
  const emails = (["sent", "reply"] as const).flatMap((direction) => {
    const timestamp = Date.parse(sample[direction] + " UTC");
    return Number.isFinite(timestamp)
      ? [{ direction, timestamp, dealId: id }]
      : [];
  });
  return {
    dealId: id,
    dealContacts: contacts.filter(involved),
    companyContacts: contacts.filter((p) => !involved(p)),
    meetings,
    emails,
    emailStatus: sample.unread
      ? "unchecked"
      : sample.issue
        ? "partial"
        : "complete",
    meetingsChecked: !sample.unread,
  };
}

export function eligibleCompanies(rows: { id: string }[]) {
  return new Map(
    rows.map((row) => [row.id, samples.get(row.id)?.company ?? row.id]),
  );
}
