import { cookies } from "next/headers";
import { evidence } from "../lib/drafts";
import { blankFilters } from "../lib/organization";
import { openStore } from "../lib/store";
import {
  eligibleCompanies,
  blocks,
  reasons,
  roles,
  samples,
} from "../lib/fixture";
import { pendingFlow, scopes } from "../lib/oauth";

import Library from "./Library";
import Masthead from "./Masthead";
import Setup from "./Setup";

export const dynamic = "force-dynamic";
export default async function Home({ searchParams }: PageProps<"/">) {
  const q = await searchParams;
  const db = openStore();
  const { grant, pending, settings, synced } = db.read();
  const rows = db.deals();
  const organization =
    grant && settings
      ? db.organization(grant.email, eligibleCompanies(rows), blankFilters)
      : undefined;
  const saved = Object.fromEntries(
    rows.map((row) => [
      row.id,
      grant ? db.draft(grant.email, row.id) : undefined,
    ]),
  );
  const research =
    grant && settings
      ? db.research(grant.email, new Set(eligibleCompanies(rows).values()))
      : {};
  const briefs =
    grant && settings
      ? db.briefs(grant.email, new Set(rows.map((row) => row.id)))
      : {};
  db.close();
  const stamp = synced
    ? new Date(synced).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : undefined;
  const deals = rows
    .map(({ activity, ...row }) => {
      const fixture = samples.get(row.id);
      const fixtureMatches =
        fixture &&
        new Date(fixture.date + " UTC").toISOString().slice(0, 10) === row.date;
      return {
        records: evidence(
          { ...row, activity },
          fixtureMatches ? fixture.sample : undefined,
        ),
        company: fixture?.company ?? row.id,
        sample:
          fixtureMatches && activity
            ? {
                ...fixture.sample,
                clarifications: fixture.sample.clarifications?.filter(
                  (item) => item.dealId === row.id,
                ),
                ...activity,
              }
            : {
                need: activity
                  ? "No summary available."
                  : "Sync library to load contacts and activity.",
                pain: "Not recorded.",
                sent: "Not checked",
                reply: "Not checked",
                platform: "",
                analytics: "",
                issue: false,
                unread: true,
                people: [],
                calls: [],
                ...activity,
              },
        ...row,
        categoryOnly: row.categoryOnly ?? settings?.reason === "loss_category",
        date: new Date(row.date).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          timeZone: "UTC",
        }),
        checked: stamp ?? "",
      };
    })
    .sort((a, b) => Number(a.id) - Number(b.id));
  const id = deals.find((d) => d.id === q.deal)?.id;
  const consent =
    !pending?.code && typeof q.consent === "string"
      ? pendingFlow(
          { pending },
          q.consent,
          (await cookies()).get("flow")?.value,
        )?.state
      : undefined;
  const library = grant && settings && !q.setup;
  return (
    <div
      className={!grant ? "auth-page" : library && id ? "app reading" : "app"}
    >
      {grant && <Masthead stamp={stamp} />}
      {q.error && (
        <p role="alert" className="notice">
          {q.error === "denied"
            ? "Connection canceled. No deals were imported."
            : q.error === "auth"
              ? "Authorization expired or was invalid. Try connecting again."
              : "Could not finish the request. Your previous data is unchanged. Please retry."}
        </p>
      )}
      {library && organization ? (
        <Library
          key={grant.email}
          initial={organization}
          saved={saved}
          initialResearch={research}
          initialBriefs={briefs}
          configured={!!process.env.CODEX_API_KEY}
          email={grant.email}
          accounts={deals}
          id={id}
        />
      ) : (
        <Setup
          email={grant?.email}
          consent={consent}
          settings={settings}
          reasons={reasons}
          blocks={blocks}
          roles={roles}
          scopes={scopes}
        />
      )}
    </div>
  );
}
