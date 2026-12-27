"use client";
import type { Attachments } from "../lib/brief";
import ClayImport from "./ClayImport";
import { type ResearchMap } from "../lib/clay";
import { DraftScope } from "./Drafting";
import type { StoredDraft } from "../lib/drafts";
import Organizer from "./Organizer";
import {
  blankFilters,
  blankPlan,
  matchesFilters,
  validate,
  type Change,
  type Organization,
} from "../lib/organization";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import {
  groupDeals,
  refreshSources,
  matchDeals,
  type Synced,
  type SessionData,
} from "./accounts";
import AccountDetail from "./AccountDetail";
import ReviewDialog, { type Panel } from "./ReviewDialog";

export default function Library({
  accounts,
  id,
  email,
  initial,
  initialBriefs,
  initialResearch,
  saved,
  configured,
}: {
  accounts: Synced[];
  id?: string;
  email: string;
  initial: Organization;
  initialBriefs: Attachments;
  initialResearch: ResearchMap;
  saved: Record<string, StoredDraft | undefined>;
  configured: boolean;
}) {
  const [briefs, setBriefs] = useState<Attachments>(initialBriefs);
  const [research, setResearch] = useState<ResearchMap>(initialResearch);
  const router = useRouter();
  const [drafts, setDrafts] = useState(saved),
    [enabled, toggle] = useState(false);
  const [query, setQuery] = useState(""),
    [open, setOpen] = useState(true),
    [pending, setPending] = useState<string[]>([]),
    [syncing, setSyncing] = useState(false);
  const [local, setLocal] = useState<Record<string, SessionData>>({});
  const [panel, show] = useState<Panel>(),
    [message, say] = useState("");
  const busy = pending.length > 0;
  const scroll = useRef(0);
  useEffect(() => {
    if (!message || busy) return;
    const t = setTimeout(() => say(""), 4000);
    return () => clearTimeout(t);
  }, [message, busy]);
  useEffect(() => {
    if (!id && scroll.current)
      window.scrollTo({ top: scroll.current, behavior: "instant" });
  }, [id]);
  const [data, setData] = useState(initial),
    [editing, edit] = useState<"plan" | "filters">(),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const groups = groupDeals(accounts);
  function results(term: string, org = data) {
    const filtered = groups.map((group) =>
      group.filter((d) =>
        matchesFilters(d, org.plans[d.company] ?? blankPlan, org.filters),
      ),
    );
    return filtered.flatMap(
      (group) =>
        group.find(
          (d) =>
            matchDeals([[d]], term).length ||
            [
              briefs[d.id]?.name ?? "",
              ...(briefs[d.id]?.blocks.map((b) =>
                b.runs.map((r) => r.text).join(""),
              ) ?? []),
              ...(org.plans[d.company]?.tags ?? []),
              ...(org.notes[d.id]?.map((n) => n.text) ?? []),
            ].some((t) => t.toLowerCase().includes(term.trim().toLowerCase())),
        ) ?? [],
    );
  }
  const rows = results(query);
  const count = Object.values(data.filters).filter(Boolean).length;
  const selected = accounts.find((d) => d.id === id);
  const current =
    selected && (!query || rows.some((d) => d.company === selected.company))
      ? selected
      : rows[0];
  const group = groups.find((g) => g[0].company === current?.company);
  function session(key: string) {
    return { ...local[key], notes: data.notes[key] };
  }
  async function saveChange(change: Change) {
    if (saving) return;
    setError("");
    try {
      validate(change);
    } catch {
      setError(
        change.kind === "plan"
          ? "Use up to 20 tags of 40 characters each and a valid date."
          : "Check the dates and amounts. Lower limits must not exceed upper limits.",
      );
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/organize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, change }),
      });
      if (!response.ok) throw Error();
      const updated: Organization = await response.json();
      setData(updated);
      edit(undefined);
      show(undefined);
      const matches = results(query, updated);
      if (
        id &&
        (change.kind === "filters" ||
          !matches.some((d) => d.company === current?.company))
      )
        router.replace(
          matches.length && !window.matchMedia("(max-width:760px)").matches
            ? "/?deal=" + matches[0].id
            : "/",
          { scroll: false },
        );
      say(
        change.kind === "filters"
          ? "Filters updated"
          : change.kind === "note"
            ? "Note saved locally"
            : "Account saved locally",
      );
    } catch {
      setError("Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  }
  function go(next: string) {
    if (!id && window.matchMedia("(max-width:760px)").matches)
      scroll.current = window.scrollY;
    router.push("/?deal=" + next);
  }
  async function refresh(ids: string[], retry = false) {
    if (busy || !ids.length || ids.length > 10) return;
    show(undefined);
    setPending(ids);
    for (let i = 0; i < ids.length; i += 2) {
      const pair = ids.slice(i, i + 2);
      say(
        (retry
          ? "Checking Gmail"
          : "Checking " +
            (i + 1) +
            (pair.length > 1 ? "–" + (i + 2) : "") +
            " of " +
            ids.length) + " · Simulated",
      );
      await new Promise((resolve) => setTimeout(resolve, 850));
      const time = new Date().toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
      });
      setLocal((old) => {
        const next = { ...old };
        for (const key of pair)
          next[key] = {
            ...old[key],
            sources: refreshSources(
              accounts.find((a) => a.id === key)!,
              old[key] ?? {},
              time,
              retry,
            ),
          };
        return next;
      });
    }
    setPending([]);
    say(
      retry
        ? "Gmail retry complete · See View sources for results (simulated)"
        : ids.length +
            " deal" +
            (ids.length === 1 ? "" : "s") +
            " checked · See View sources for results · Local notes preserved",
    );
  }
  async function sync() {
    if (syncing) return;
    setSyncing(true);
    say("Syncing library…");
    try {
      const response = await fetch("/connect", {
        method: "POST",
        body: new URLSearchParams({ action: "sync" }),
      });
      if (!response.ok || new URL(response.url).searchParams.has("error"))
        throw Error();
      router.refresh();
      say("Library synced · Deals, contacts and activity saved locally");
    } catch {
      say("Could not sync the library. Try again.");
    } finally {
      setSyncing(false);
    }
  }
  return (
    <>
      <form
        className="tools"
        onSubmit={(e) => {
          e.preventDefault();
          void sync();
        }}
      >
        <span>
          {accounts.length} closed-lost deals · {email}
        </span>
        <Link href="/?setup=1">Settings</Link>
        <button className="action" disabled={syncing}>
          {syncing ? "Syncing…" : "Sync library"}
        </button>
      </form>
      <div className="work">
        <aside className="rail" aria-label="Accounts">
          <div className="rail-inner">
            <button
              className="menu-collapse-toggle"
              aria-expanded={open}
              aria-controls="deal-menu-body"
              onClick={() => setOpen(!open)}
            >
              Deal menu
              <span className="collapse-indicator" aria-hidden>
                {open ? "−" : "+"}
              </span>
            </button>
            <div id="deal-menu-body" hidden={!open}>
              <div className="rail-head">
                <div className="eyebrow">Account index</div>
                <input
                  className="search"
                  type="search"
                  placeholder="Search accounts, people, tags, notes…"
                  aria-label="Search accounts"
                  value={query}
                  onChange={(e) => {
                    const term = e.target.value;
                    setQuery(term);
                    if (id) {
                      const first = results(term)[0];
                      router.replace(first ? "/?deal=" + first.id : "/", {
                        scroll: false,
                      });
                    }
                  }}
                />
                <div className="filter-bar">
                  <button
                    className="inline"
                    onClick={() => {
                      setError("");
                      edit("filters");
                    }}
                  >
                    Filters{count ? " (" + count + ")" : ""}
                  </button>
                  {count > 0 && (
                    <button
                      className="inline"
                      disabled={saving}
                      onClick={() =>
                        saveChange({ kind: "filters", value: blankFilters })
                      }
                    >
                      Clear filters
                    </button>
                  )}
                </div>
                {!editing && !panel && error && <p role="alert">{error}</p>}
                <div className="count" aria-live="polite">
                  {rows.length} of {groups.length} records
                </div>
              </div>
              <div className="account-list">
                {rows.map((d) => (
                  <button
                    key={d.company}
                    aria-current={current?.company === d.company}
                    className={
                      "account" +
                      (current?.company === d.company ? " active" : "")
                    }
                    onClick={() => go(d.id)}
                  >
                    <span className="name">{d.name}</span>
                    {data.plans[d.company]?.status && (
                      <span className="micro plan-summary">
                        {data.plans[d.company].status}
                      </span>
                    )}
                    <span className="micro">
                      Closed lost · {d.date}
                      {groups.find((g) => g[0].company === d.company)!.length >
                        1 &&
                        " · " +
                          groups.find((g) => g[0].company === d.company)!
                            .length +
                          " deals"}
                    </span>
                  </button>
                ))}
                {!rows.length && (
                  <>
                    <p>
                      {accounts.length
                        ? "No accounts match your search."
                        : "No closed-lost deals for this owner."}
                    </p>
                    {query && (
                      <button className="inline" onClick={() => setQuery("")}>
                        Clear search
                      </button>
                    )}
                  </>
                )}
              </div>
              {!!accounts.length && (
                <div id="batch">
                  <ClayImport
                    accounts={groups.map((g) => g[0])}
                    save={async (rows) => {
                      const response = await fetch("/clay", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ email, rows }),
                      });
                      if (!response.ok) throw Error();
                      setResearch(await response.json());
                      say("Clay research imported · " + rows.length + " rows");
                    }}
                  />
                  <button
                    className="inline"
                    disabled={busy}
                    onClick={() => show("batch")}
                  >
                    Refresh selected deals
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>
        {current && group && (
          <DraftScope
            key={current.id}
            d={current}
            email={email}
            configured={configured}
            enabled={enabled}
            toggle={toggle}
            saved={drafts[current.id]}
            update={(value) => {
              setDrafts((old) => ({ ...old, [current.id]: value }));
              say(value ? "Reviewed draft saved locally" : "Draft deleted");
            }}
          >
            <AccountDetail
              key={current.id}
              d={current}
              choices={group}
              position={groups.indexOf(group) + 1}
              total={groups.length}
              state={session(current.id)}
              upload={{
                attachment: briefs[current.id],
                change: async (file) => {
                  const response = await fetch("/brief", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      email,
                      deal: current.id,
                      action: file ? "attach" : "remove",
                      previous: briefs[current.id]?.uploaded ?? null,
                      name: file?.brief.name,
                      raw: file?.raw,
                    }),
                  });
                  if (!response.ok) throw Error();
                  const value = (await response.json()) ?? undefined;
                  setBriefs((old) => ({ ...old, [current.id]: value }));
                  say(
                    value
                      ? "Brief attached to opportunity"
                      : "Uploaded brief removed",
                  );
                },
              }}
              research={research[current.company]}
              plan={data.plans[current.company]}
              organize={() => {
                setError("");
                edit("plan");
              }}
              go={go}
              back={() => router.replace("/", { scroll: false })}
              show={show}
              refreshing={pending.includes(current.id)}
              busy={busy}
              refresh={refresh}
              sync={sync}
              syncing={syncing}
            />
          </DraftScope>
        )}
      </div>
      {editing && (
        <Organizer
          accounts={accounts}
          deal={editing === "plan" ? current : undefined}
          data={data}
          close={() => {
            edit(undefined);
            setError("");
          }}
          save={saveChange}
          saving={saving}
          error={error}
        />
      )}
      {panel !== undefined && (
        <ReviewDialog
          key={current?.id}
          panel={panel}
          preselect={!!current}
          show={show}
          d={current ?? accounts[0]}
          all={groups.flat()}
          state={session((current ?? accounts[0]).id)}
          saving={saving}
          error={error}
          save={(patch) => {
            if (current && patch.notes) {
              void saveChange({
                kind: "note",
                id: current.id,
                value: patch.notes[patch.notes.length - 1].text,
              });
              return;
            }
            if (current)
              setLocal((old) => ({
                ...old,
                [current.id]: { ...old[current.id], ...patch },
              }));
            show(undefined);
          }}
          busy={busy}
          refresh={refresh}
        />
      )}
      <div role="status" id="toast" hidden={!message}>
        {message}
      </div>
    </>
  );
}
