import { mergePeople, type Sample } from "../app/accounts";
import type { Row, Settings } from "./store";

type Contact = Sample["people"][number] & {
  properties?: Record<string, boolean>;
};
type Meeting = Sample["calls"][number] & {
  id: string;
  dealId: string;
  confirmed: boolean;
};
export type Associations = {
  dealId: string;
  dealContacts: Contact[];
  companyContacts: Contact[];
  emails: { dealId: string; direction: "sent" | "reply"; timestamp: number }[];
  meetings: Meeting[];
  emailStatus: "complete" | "partial" | "unchecked";
  meetingsChecked: boolean;
};

export function missingRoles(roles: string[], people: Sample["people"]) {
  const aliases: Record<string, string[]> = {
    ceo: ["chief executive officer"],
    cmo: ["chief marketing officer"],
    "vp marketing": [
      "vp of marketing",
      "vice president of marketing",
      "vice president marketing",
    ],
    "marketing director": ["director of marketing"],
  };
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  return roles.filter((role) => {
    const key = normalize(role);
    return !people.some((p) =>
      [key, ...(aliases[key] ?? [])].some((alias) =>
        (" " + normalize(p.role) + " ").includes(" " + alias + " "),
      ),
    );
  });
}

export function projectActivity(records: Associations[], settings: Settings) {
  const groups = records.map((record) => {
    const people = [...record.dealContacts, ...record.companyContacts].map(
      (p) => ({
        ...p,
        role: p.role.trim() || "Title not verified",
        status:
          p.properties?.hs_email_optout || p.properties?.[settings.blocked]
            ? "Do not contact"
            : p.status,
      }),
    );
    return { record, people };
  });
  const scope = groups.flatMap((group) => group.people);
  return new Map(
    groups.map(({ record: r, people }) => {
      const contacts = mergePeople(people, scope);
      function latest(direction: "sent" | "reply") {
        let latest = -Infinity;
        for (const email of r.emails)
          if (
            email.dealId === r.dealId &&
            email.direction === direction &&
            Number.isFinite(new Date(email.timestamp).getTime())
          )
            latest = Math.max(latest, email.timestamp);
        if (latest === -Infinity)
          return r.emailStatus === "complete"
            ? "None found"
            : r.emailStatus === "partial"
              ? "Unconfirmed"
              : "Not checked";
        return new Date(latest).toLocaleDateString("en-US", {
          timeZone: "UTC",
          year: "numeric",
          month: "short",
          day: "numeric",
        });
      }
      const calls = [
        ...new Map(
          r.meetings
            .filter((m) => m.confirmed && m.dealId === r.dealId)
            .map((m) => [m.id, m]),
        ).values(),
      ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
      return [
        r.dealId,
        {
          people: contacts,
          calls,
          sent: latest("sent"),
          reply: latest("reply"),
          missingRoles: missingRoles(settings.roles, contacts),
          unread: !r.meetingsChecked,
          emailUnchecked: r.emailStatus === "unchecked",
        },
      ];
    }),
  );
}

export type ActivitySnapshot = Pick<
  Sample,
  | "people"
  | "calls"
  | "sent"
  | "reply"
  | "missingRoles"
  | "unread"
  | "emailUnchecked"
>;

// Only request associations after owner and stage filtering. Apply restrictions
// across all eligible associations before writing any of them to disk.
export function attachActivity(
  rows: Row[],
  settings: Settings,
  read: (id: string) => Associations,
): Row[] {
  const activity = projectActivity(
    rows.map((row) => {
      const record = read(row.id);
      if (record.dealId !== row.id)
        throw Error("Mismatched activity association");
      return record;
    }),
    settings,
  );
  return rows.map((row) => ({ ...row, activity: activity.get(row.id) }));
}
