import {
  sourceResults,
  coverage,
  lossText,
  lossLabel,
  lossEvidence,
  speaker,
  statements,
} from "./accounts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { month, money, type Synced, type SessionData } from "./accounts";
export type Panel = "batch" | "note" | "compare" | "sources" | number;
export type Controls = {
  d: Synced;
  state: SessionData;
  busy: boolean;
  refreshing?: boolean;
  refresh: (ids: string[], retry?: boolean) => void;
  show: (panel?: Panel) => void;
};
export function Notes({ state }: { state: SessionData }) {
  return state.notes?.map((n, i) => (
    <div className="entry" key={i}>
      <small>My note · {n.date} · Saved locally</small>
      <p className="note">{n.text}</p>
    </div>
  ));
}
function entry(label: string, text: ReactNode) {
  return (
    <div className="entry">
      <small>{label}</small>
      <p>{text}</p>
    </div>
  );
}
export default function ReviewDialog({
  panel,
  preselect = true,
  saving,
  error,
  show,
  d,
  all,
  state,
  save,
  busy,
  refresh,
}: Controls & {
  panel: Panel;
  preselect?: boolean;
  saving?: boolean;
  error?: string;
  all: Synced[];
  save: (patch: SessionData) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [memo, setMemo] = useState(""),
    [ids, setIds] = useState(preselect ? [d.id] : []);
  useEffect(() => {
    const el = ref.current!;
    const trigger = document.activeElement;
    el.showModal();
    el.scrollTop = 0;
    if (panel === "note") el.querySelector("textarea")?.focus();
    return () => {
      if (trigger instanceof HTMLElement && !el.isConnected) trigger.focus();
    };
  }, [panel]);
  const s = d.sample,
    { conflict } = lossEvidence(d),
    { gmail, gong, crm: time } = sourceResults(d, state);
  const failed = gmail.status === "Check failed";
  const title =
    typeof panel === "number"
      ? s.calls[panel].title
      : {
          batch: "Refresh selected deals",
          note: "Add a local note",
          compare: conflict ? "Compare evidence" : "Deal evidence",
          sources: "Sources for this deal",
        }[panel];
  return (
    <dialog
      ref={ref}
      aria-labelledby="modalTitle"
      onClose={() => show(undefined)}
    >
      <div className="between">
        <h2 id="modalTitle">{title}</h2>
        <button
          className="plain"
          aria-label="Close"
          onClick={() => ref.current?.close()}
        >
          ×
        </button>
      </div>
      {panel !== "batch" && (
        <p>
          {d.name} · {month(d)}
        </p>
      )}
      {panel === "batch" && (
        <>
          <p>
            Choose up to 10 opportunities. Simulated checks run two at a time.
          </p>
          {all.map((a) => (
            <label className="batch" key={a.id}>
              <input
                type="checkbox"
                checked={ids.includes(a.id)}
                disabled={!ids.includes(a.id) && ids.length >= 10}
                onChange={(e) =>
                  setIds(
                    e.target.checked
                      ? [...ids, a.id]
                      : ids.filter((x) => x !== a.id),
                  )
                }
              />
              <span>
                <b>{a.name}</b>
                <br />
                <small>
                  {a.date} · {a.category} · {money(a.amount, a.currency)}
                </small>
              </span>
            </label>
          ))}
          <button
            className="btn primary"
            disabled={busy || !ids.length || ids.length > 10}
            onClick={() => refresh(ids)}
          >
            Refresh {ids.length} deal{ids.length === 1 ? "" : "s"}
          </button>
        </>
      )}
      {panel === "note" && (
        <>
          {error && <p role="alert">{error}</p>}
          <label htmlFor="memo">My interpretation</label>
          <textarea
            id="memo"
            rows={4}
            maxLength={1200}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
          />
          <small>
            Saved locally for this opportunity. No changes to HubSpot.
          </small>
          <div className="flex foot">
            <button
              className="btn primary"
              disabled={saving || !memo.trim()}
              onClick={() =>
                save({
                  notes: [
                    ...(state.notes ?? []),
                    { text: memo.trim(), date: new Date().toLocaleString() },
                  ],
                })
              }
            >
              Save note
            </button>
            <button className="plain" onClick={() => ref.current?.close()}>
              Cancel
            </button>
          </div>
        </>
      )}
      {panel === "compare" && (
        <>
          {entry(
            "HubSpot · " + d.date + " · " + d.category + " · " + lossLabel(d),
            lossText(d),
          )}
          {s.calls.map((call) => (
            <div key={call.date}>
              {entry("Gong · " + call.title + " · " + call.date, call.text)}
            </div>
          ))}
          {statements(d).map((c) => (
            <div key={c.record}>
              {entry(
                "Buyer clarification · " +
                  speaker(d, c) +
                  " · " +
                  c.date +
                  " · " +
                  c.record,
                "“" + c.quote + "”",
              )}
            </div>
          ))}
          {conflict && (
            <>
              {" "}
              <div className="context">
                <b>
                  {state.reviewed ? "Reviewed locally" : "Two explanations"}
                </b>
                <p>
                  The buyer’s explanation differs from the recorded loss
                  category. Both records stay visible.
                </p>
              </div>
            </>
          )}
          <Notes state={state} />
          <div className="flex foot">
            <button className="btn" onClick={() => show("note")}>
              Add my interpretation
            </button>
            {conflict && !state.reviewed && (
              <button
                className="btn primary"
                onClick={() => save({ reviewed: true })}
              >
                Mark reviewed
              </button>
            )}
          </div>
        </>
      )}
      {panel === "sources" && (
        <>
          <small>Simulated checks · Only this opportunity</small>
          {entry(
            "HubSpot · " + time,
            "Deal properties and company associations.",
          )}
          {entry(
            "Gmail · " + coverage(gmail),
            gmail.status === "Matched"
              ? "Matched correspondence for this opportunity."
              : gmail.status === "None found"
                ? "No matching email in " + month(d) + "."
                : failed
                  ? "No new reply data. Known dates retained."
                  : gmail.status === "Unavailable"
                    ? "No email result returned."
                    : "Mailbox history hasn’t been checked.",
          )}
          {entry(
            "Gong · " + coverage(gong),
            gong.status === "Matched"
              ? s.calls.length +
                  " meeting record(s). Recording access varies by call."
              : gong.status === "None found"
                ? "No matching meetings in " + month(d) + "."
                : gong.status === "Unavailable"
                  ? "No meeting result returned."
                  : "Call history hasn’t been checked.",
          )}
          {s.later &&
            entry(
              "Apollo via Clay · " + time,
              "One additional company contact. Email verification unavailable.",
            )}
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => refresh([d.id], failed)}
          >
            {failed ? "Retry Gmail" : "Refresh deal"}
          </button>
        </>
      )}
      {typeof panel === "number" && (
        <p>
          {s.calls[panel].date} · Recording playback is unavailable in this
          fictional demo.
        </p>
      )}
    </dialog>
  );
}
