import BriefUpload, { type BriefControls } from "./BriefUpload";
import { DraftButton, DraftText } from "./Drafting";
import type { Plan } from "../lib/organization";
import {
  sourceResults,
  lossText,
  lossLabel,
  lossEvidence,
  speaker,
} from "./accounts";
import { useState, type ReactNode } from "react";
import { type Synced, month, money } from "./accounts";
import SampleBrief from "./SampleBrief";

const stackLabels = [
  "Commerce / site",
  "Email / SMS",
  "Analytics / warehouse",
  "Other systems",
];
const titles = [
  "Current CRM disposition",
  "What happened",
  "Deal brief",
  "Company contacts",
  "Technology stack",
  "Call library",
];
const number = (n: number) => String(n).padStart(2, "0");

import { Notes, type Controls } from "./ReviewDialog";
export default function AccountDetail({
  d,
  choices,
  upload,
  research,
  plan,
  organize,
  position,
  total,
  state,
  go,
  back,
  show,
  busy,
  refreshing,
  refresh,
  sync,
  syncing,
}: Controls & {
  sync: () => void;
  syncing: boolean;
  choices: Synced[];
  upload?: BriefControls;
  research?: import("../lib/clay").Research[];
  plan?: Plan;
  organize?: () => void;
  position: number;
  total: number;
  go: (id: string) => void;
  back: () => void;
}) {
  const [closed, setClosed] = useState<number[]>([]);
  const s = d.sample,
    { buyer: c, conflict } = lossEvidence(d),
    previous = choices[choices.indexOf(d) + 1];
  const difference =
    previous &&
    d.currency &&
    previous.currency === d.currency &&
    d.amount != null &&
    previous.amount != null
      ? d.amount - previous.amount
      : null;
  const { gmail, gong } = sourceResults(d, state);
  const failed = gmail.status === "Check failed",
    unchecked = gong.status === "Not checked" || gong.status === "Unavailable";
  const sent = gmail.sent ?? gmail.status,
    reply = gmail.reply ?? gmail.status;
  const people = s.people;
  const stack = [
    s.platform,
    s.messaging ?? "Not recorded",
    s.analytics,
    s.other ?? "Not recorded",
  ];
  const brief = !!s.calls.length || !!c || s.annual != null;
  const evidence = (
    <button className="inline" onClick={() => show("compare")}>
      {conflict ? "Compare evidence" : "View evidence"}
    </button>
  );
  // Opt-outs reach HubSpot's API minutes after the change, so a recent sync can miss one.
  const freshness = people.length > 0 && d.checked && (
    <div className="canvas-reconciliation contact-freshness">
      <b>Contacts last synced {d.checked}.</b> A new opt-out can take a few
      minutes to appear. Sync again before contacting anyone.{" "}
      <button className="inline" disabled={syncing} onClick={sync}>
        {syncing ? "Syncing…" : "Sync now"}
      </button>
    </div>
  );
  function jump(index: number) {
    setClosed(closed.filter((i) => i !== index));
    requestAnimationFrame(() =>
      document.getElementById("card-" + index)?.scrollIntoView(),
    );
  }
  function card(index: number, note: string, children: ReactNode, style = "") {
    const expanded = !closed.includes(index);
    return (
      <section
        id={"card-" + index}
        className={[
          index === 4 ? "stack-section" : "section",
          style,
          expanded ? "" : "is-collapsed",
        ].join(" ")}
        aria-label={titles[index]}
      >
        <div className="section-head">
          <button
            className="section-collapse-toggle"
            aria-expanded={expanded}
            aria-controls={"body-" + index}
            onClick={() =>
              setClosed(
                expanded
                  ? [...closed, index]
                  : closed.filter((i) => i !== index),
              )
            }
          >
            <span>
              <span className="card-title" role="heading" aria-level={3}>
                {titles[index]}
              </span>
              <span className="section-note">{note}</span>
            </span>
            <span className="collapse-indicator" aria-hidden>
              {expanded ? "Collapse −" : "Expand +"}
            </span>
          </button>
        </div>
        <div
          className="collapsible-body"
          id={"body-" + index}
          hidden={!expanded}
        >
          {children}
        </div>
      </section>
    );
  }
  return (
    <main className="detail">
      <button className="action back" onClick={back}>
        ← All accounts
      </button>
      <div className="detail-top">
        <div className="kicker">
          <span>
            Account {number(position)} / {number(total)}
          </span>
          <span>Closed lost · {d.pipeline}</span>
        </div>
        <h2>{d.name}</h2>
        {choices.length > 1 && (
          <label className="pick-deal">
            <select
              aria-label="Opportunity"
              value={d.id}
              onChange={(e) => go(e.target.value)}
            >
              {choices.map((a) => (
                <option key={a.id} value={a.id}>
                  {month(a)} · {money(a.amount, a.currency)} · {a.category}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className="last-email-date">
          <span>Last outreach · {sent}</span>
          <span>Last buyer response · {reply}</span>
        </p>
        <p className="detail-lede">
          {money(d.amount, d.currency)} ·{" "}
          {unchecked
            ? gong.status === "Unavailable"
              ? "Meeting history unavailable"
              : "Meetings unchecked"
            : s.calls.length +
              " meeting" +
              (s.calls.length === 1 ? "" : "s")}{" "}
          · {people.length} contact{people.length === 1 ? "" : "s"} ·{" "}
          {brief ? 3 : 0} brief sections
          {upload?.attachment && " · 1 attachment"}
        </p>
        <div className="actions">
          <button className="action primary" disabled>
            HubSpot deal ↗
          </button>
          <button className="action" onClick={() => jump(5)}>
            Meetings ↓
          </button>
          <button className="action" onClick={() => jump(2)}>
            View deal brief ↓
          </button>
          <button
            className="action"
            disabled={busy}
            onClick={() => refresh([d.id])}
          >
            {refreshing ? "Refreshing…" : "Refresh deal"}
          </button>
        </div>
        {organize && (
          <div className="account-plan">
            <button className="inline" onClick={organize}>
              Organize account
            </button>
            <DraftButton />
            {plan?.status && <strong>{plan.status}</strong>}
            {plan?.next && <span>Next step · {plan.next}</span>}
            {plan?.tags.length ? <span>{plan.tags.join(" · ")}</span> : null}
          </div>
        )}
        {research?.length ? (
          <details className="clay-row">
            <summary>Clay research · {research.length}</summary>
            {research.map((r, i) => (
              <article key={i}>
                <strong>{r.field}</strong>
                <p>{r.text}</p>
                <small>
                  {r.source} · Imported{" "}
                  {new Date(r.imported).toLocaleDateString("en-US")} · Account
                  research
                </small>
              </article>
            ))}
          </details>
        ) : null}
      </div>
      <div className="page-tools">
        <button className="action" onClick={() => show("sources")}>
          View sources
        </button>
        <button className="action" onClick={() => setClosed([])}>
          Expand all
        </button>
        <button
          className="action"
          onClick={() => setClosed(titles.map((_, i) => i))}
        >
          Collapse all
        </button>
      </div>
      {card(
        0,
        "Synced " + d.checked,
        <>
          <div className="crm-facts">
            <div>
              <small>Owner / pipeline</small>
              {d.owner} / {d.pipeline}
            </div>
            <div>
              <small>Close date</small>
              {d.date}
            </div>
            <div>
              <small>Closed-lost category</small>
              {d.category}
            </div>
          </div>
          <p className="crm-loss">{lossText(d)}</p>
          <div className="crm-source">
            HubSpot · {lossLabel(d)}. {evidence}
            <button className="inline" onClick={() => show("note")}>
              Add a note
            </button>
          </div>
          {c && (
            <div className="canvas-reconciliation">
              <b>Buyer clarification · {c.date}</b> · {speaker(d, c)}{" "}
              {conflict &&
                (state.reviewed ? "Reviewed locally" : "Needs review")}
              <br />
              {c.summary}
            </div>
          )}
          {failed && (
            <div className="canvas-reconciliation">
              Gmail check failed. Known dates are retained.{" "}
              <button
                className="inline"
                disabled={busy}
                onClick={() => refresh([d.id], true)}
              >
                Retry Gmail
              </button>
            </div>
          )}
          {state.notes && (
            <div className="saved">
              <Notes state={state} />
            </div>
          )}
        </>,
        "crm-section",
      )}
      {card(
        1,
        unchecked
          ? "Meetings · " + gong.status
          : s.calls.length
            ? "From associated calls and noted context"
            : "From saved deal notes",
        <>
          <div className="story-grid">
            {[
              ["Conversation", s.conversation ?? s.need],
              ["Pain points", s.pain],
            ].map(([label, value]) => (
              <div className="story" key={label}>
                <div className="eyebrow">{label}</div>
                <DraftText
                  section={label === "Conversation" ? "Outcome" : "Pain points"}
                >
                  <p>{value || "Not recorded"}</p>
                </DraftText>
              </div>
            ))}
          </div>
          {previous && s.change && (
            <div className="changes">
              <b>What changed since {month(previous)}?</b> {s.change}{" "}
              {difference !== null &&
                Number.isFinite(difference) &&
                difference > 0 && (
                  <>
                    The proposal increased by {money(difference, d.currency)}
                    .{" "}
                  </>
                )}
              <button className="inline" onClick={() => go(previous.id)}>
                Review earlier opportunity
              </button>
            </div>
          )}
        </>,
      )}
      {card(
        2,
        (brief ? "3 sections · " + month(d) + " evaluation" : "0 sections") +
          (upload?.attachment ? " · 1 attachment" : ""),
        <>
          {upload && <BriefUpload deal={d} {...upload} />}
          {brief ? (
            <SampleBrief d={d} compare={() => show("compare")} />
          ) : (
            <p>
              {unchecked
                ? "Deal history · " + gong.status
                : "No historical summary is available for this evaluation."}
            </p>
          )}
        </>,
        "canvas-section",
      )}
      {card(
        3,
        people.length +
          " known contact" +
          (people.length === 1 ? "" : "s") +
          " · one entry per person",
        <>
          {!people.length && <p>No verified contact records.</p>}
          {freshness}
          <p className="contact-intro">
            People associated with {d.name} during the evaluation and in later
            research.
          </p>
          {[true, false].map((involved) => {
            const list = people.filter(
              (p) =>
                s.calls.some((call) => call.participantIds.includes(p.id)) ===
                involved,
            );
            return list.length ? (
              <div className="contact-group" key={String(involved)}>
                <h4>
                  {involved
                    ? "Involved in this deal"
                    : "Other company contacts"}
                </h4>
                <ol className="contact-list">
                  {list.map((p) => (
                    <li className="contact-record" key={p.id}>
                      <div>
                        <div className="contact-name">{p.name}</div>
                        <span className="contact-source">{p.source}</span>
                      </div>
                      <div>
                        <p className="contact-role">{p.role}</p>
                        {p.status ? (
                          <p className="contact-source">
                            {p.status} · Contact details withheld.
                          </p>
                        ) : (
                          <div className="contact-links">
                            <span>{p.email}</span>
                            <span>{p.phone}</span>
                          </div>
                        )}
                        <details>
                          <summary>Role, involvement and source notes</summary>
                          <ul>
                            <li>
                              {involved
                                ? s.calls
                                    .filter((call) =>
                                      call.participantIds.includes(p.id),
                                    )
                                    .map(
                                      (call) => call.title + " · " + call.date,
                                    )
                                    .join(" / ")
                                : "Company association only. Participation in this deal is unconfirmed."}
                            </li>
                            <li>{p.source}</li>
                          </ul>
                        </details>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null;
          })}
          <p className="contact-coverage">
            {s.missingRoles && s.missingRoles.length > 0 && (
              <>
                <strong>Selected roles not found in contact titles</strong> ·{" "}
                {s.missingRoles.join(", ")}
                <br />
              </>
            )}
            Contact details are fictional. Restrictions apply across sources.
          </p>
        </>,
        "contact-outline",
      )}
      {card(
        4,
        "At the time of evaluation",
        stack.some((value) => value && value !== "Not recorded") ? (
          <>
            <DraftText section="Technology" />{" "}
            <div className="stack-grid">
              {stack.map((value, i) => (
                <div key={i} className="stack-cell">
                  <span className="eyebrow">{stackLabels[i]}</span>
                  <p>{value || "Not recorded"}</p>
                </div>
              ))}
            </div>
            <div className="stack-sources">
              Evaluation notes {s.evaluationDate && " · " + s.evaluationDate} ·{" "}
              <button className="inline" onClick={() => jump(5)}>
                Call library
              </button>
            </div>
            {s.later && <p className="explanation">{s.later}</p>}
          </>
        ) : (
          <p>
            {unchecked
              ? "Technology history · " + gong.status
              : "No tools named in the checked deal notes."}
          </p>
        ),
      )}
      {card(
        5,
        unchecked
          ? gong.status
          : s.calls.length +
              " linked " +
              (s.calls.length === 1 ? "entry" : "entries"),
        <div className="call-list">
          {s.calls.length ? (
            s.calls.map((call, i) => (
              <div className="call" key={call.id ?? call.date}>
                <div>
                  <strong>{call.title}</strong>
                  <time>{call.date}</time>
                  <small>{call.attendees.join(", ")}</small>
                  <p>{call.text}</p>
                </div>
                {call.restricted ? (
                  <small>Recording restricted</small>
                ) : (
                  <button className="inline" onClick={() => show(i)}>
                    Open recording ↗
                  </button>
                )}
              </div>
            ))
          ) : (
            <p>
              {unchecked
                ? "Meeting history · " + gong.status
                : "No matching meetings in HubSpot or Gong for " +
                  month(d) +
                  "."}
            </p>
          )}
        </div>,
      )}
      <footer className="footnote">
        <strong>Source and freshness.</strong> HubSpot supplies the recorded
        deal details. Activity sources are checked separately.{" "}
        <button className="inline" onClick={() => show("sources")}>
          View sources
        </button>{" "}
        · Fictional data. Notes are saved locally. Review flags clear on reload.
      </footer>
    </main>
  );
}
