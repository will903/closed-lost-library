import {
  createContext,
  useContext,
  useRef,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import {
  sections,
  type Draft,
  type Evidence,
  type Section,
  type StoredDraft,
} from "../lib/drafts";
import { month, type Synced } from "./accounts";

const DraftContext = createContext<{
  open: () => void;
  active?: StoredDraft;
  stale: boolean;
  enabled: boolean;
} | null>(null);
function Source({ record }: { record: Evidence }) {
  return (
    <details className="draft-source">
      <summary>
        {record.label} · {record.date}
      </summary>
      <p>{record.text}</p>
    </details>
  );
}
function label(draft: Draft) {
  return (
    (draft.provider === "codex"
      ? "AI-written · OpenAI via Codex"
      : "Offline preview · No AI") + (draft.edited ? " · Edited locally" : "")
  );
}
export function DraftButton() {
  const ctx = useContext(DraftContext);
  if (!ctx) return null;
  return (
    <button className="inline" onClick={ctx.open}>
      {ctx.stale
        ? "Sources changed · Review draft"
        : ctx.active
          ? "Review draft"
          : ctx.enabled
            ? "Draft summary"
            : "AI drafting · Off"}
    </button>
  );
}
export function DraftText({
  section,
  children,
}: {
  section: Section;
  children?: ReactNode;
}) {
  const ctx = useContext(DraftContext);
  const saved = ctx?.active;
  const claims = saved?.draft.claims.filter((c) => c.section === section);
  if (!claims?.length || !saved) return children;
  return (
    <div className="draft-text">
      <small>{label(saved.draft)}</small>
      {claims.map((claim, i) => {
        const record = saved.records.find((r) => r.id === claim.source);
        return record ? (
          <div key={i}>
            <p>{claim.text}</p>
            <Source record={record} />
          </div>
        ) : null;
      })}
    </div>
  );
}
type Props = {
  d: Synced;
  email: string;
  configured: boolean;
  enabled: boolean;
  toggle: (on: boolean) => void;
  saved?: StoredDraft;
  update: (value?: StoredDraft) => void;
  children: ReactNode;
};
export function DraftScope({ children, ...props }: Props) {
  const [open, setOpen] = useState(false);
  const stale =
    !!props.saved &&
    JSON.stringify(props.saved.records) !== JSON.stringify(props.d.records);
  return (
    <DraftContext.Provider
      value={{
        open: () => setOpen(true),
        active: stale ? undefined : props.saved,
        stale,
        enabled: props.enabled,
      }}
    >
      {children}
      {open && (
        <DraftEditor {...props} stale={stale} close={() => setOpen(false)} />
      )}
    </DraftContext.Provider>
  );
}
function DraftEditor({
  d,
  email,
  configured,
  enabled,
  toggle,
  saved,
  update,
  close,
  stale,
}: Omit<Props, "children"> & { close: () => void; stale: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null),
    abort = useRef<AbortController | null>(null);
  const [draft, setDraft] = useState(stale ? undefined : saved?.draft),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const records = d.records ?? [];
  useEffect(() => {
    const trigger = document.activeElement;
    dialog.current?.showModal();
    return () => {
      abort.current?.abort();
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, []);
  async function run(action: "preview" | "codex" | "save" | "delete") {
    if (busy) return;
    setBusy(action);
    setError("");
    const controller = new AbortController();
    abort.current = controller;
    try {
      const response = await fetch("/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          email,
          id: d.id,
          records,
          action,
          consent: enabled,
          draft: action === "save" ? draft : undefined,
        }),
      });
      if (response.status === 409) {
        setError("Sources changed. Reload before reviewing this opportunity.");
        return;
      }
      if (!response.ok) throw Error();
      const value: Draft | null = await response.json();
      if (action === "save" || action === "delete") {
        update(value ? { draft: value, records } : undefined);
        close();
      } else if (value) setDraft(value);
    } catch {
      if (!controller.signal.aborted)
        setError(
          "Could not complete the request. Saved work is unchanged. Check the source records or Codex setup and retry.",
        );
    } finally {
      setBusy("");
    }
  }
  return (
    <dialog
      ref={dialog}
      className="draft-dialog"
      aria-labelledby="draft-heading"
      onClose={close}
    >
      <div className="between">
        <h2 id="draft-heading">Review deal summary</h2>
        <button className="plain" aria-label="Close" onClick={close}>
          ×
        </button>
      </div>
      <p>
        {d.name} · {month(d)}
      </p>
      <div className="draft-settings">
        <label>
          <input
            type="checkbox"
            checked={enabled}
            disabled={!configured || !!busy}
            onChange={(e) => toggle(e.target.checked)}
          />{" "}
          Enable AI drafting for this session
        </label>
        <p>
          Only “Generate with Codex” sends the records below to OpenAI. This may
          incur API charges. Private notes and contact methods are excluded.
        </p>
        {!configured && (
          <small>
            AI is off. To enable it, install Codex and set CODEX_API_KEY on the
            local server before starting the app.
          </small>
        )}
      </div>
      <details className="draft-input">
        <summary>View input records ({records.length})</summary>
        {records.map((r) => (
          <Source key={r.id} record={r} />
        ))}
      </details>
      {stale && (
        <details>
          <summary>Sources changed · Previous draft hidden</summary>
          {saved?.draft.claims.map((c, i) => (
            <p key={i}>{c.text}</p>
          ))}
          {saved?.records.map((r) => (
            <Source key={r.id} record={r} />
          ))}
        </details>
      )}
      <div className="flex">
        <button
          className="btn"
          disabled={!!busy || !records.some((r) => r.sections.length === 1)}
          onClick={() => run("preview")}
        >
          Offline preview
        </button>
        <button
          className="btn primary"
          disabled={!enabled || !records.length || !!busy}
          onClick={() => run("codex")}
        >
          Generate with Codex
        </button>
      </div>
      <p className="muted">
        Offline preview uses excerpts on this device. Generating again replaces
        unsaved edits.
      </p>
      {!records.length && <p>No dated evidence is available for this deal.</p>}
      {busy && (
        <p role="status">
          {busy === "codex" ? "Drafting with Codex…" : "Working…"}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {draft && (
        <>
          <strong>{label(draft)}</strong>
          <p className="muted">
            Check each statement against its source before saving. Edits apply
            to this opportunity only.
          </p>
          {sections.map((section) => {
            const claims = draft.claims
              .map((claim, i) => ({ claim, i }))
              .filter(({ claim }) => claim.section === section);
            return (
              <div className="entry" key={section}>
                <b>{section}</b>
                {!claims.length && (
                  <p className="muted">No draft for this section.</p>
                )}
                {claims.map(({ claim, i }) => (
                  <div key={i} className="draft-claim">
                    <textarea
                      aria-label={section + " statement " + (i + 1)}
                      rows={3}
                      maxLength={500}
                      value={claim.text}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          edited: true,
                          claims: draft.claims.map((c, j) =>
                            j === i ? { ...c, text: e.target.value } : c,
                          ),
                        })
                      }
                    />
                    <Source
                      record={records.find((r) => r.id === claim.source)!}
                    />
                    <button
                      className="inline"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          edited: true,
                          claims: draft.claims.filter((_, j) => j !== i),
                        })
                      }
                    >
                      Remove statement
                    </button>
                  </div>
                ))}
              </div>
            );
          })}
        </>
      )}
      <div className="flex foot">
        {draft && (
          <button
            className="btn primary"
            disabled={
              !!busy ||
              !draft.claims.length ||
              draft.claims.some((c) => !c.text.trim())
            }
            onClick={() => run("save")}
          >
            Save reviewed draft
          </button>
        )}
        {saved && (
          <button
            className="plain"
            disabled={!!busy}
            onClick={() => {
              if (window.confirm("Delete this saved draft and its edits?"))
                void run("delete");
            }}
          >
            Delete draft
          </button>
        )}
      </div>
    </dialog>
  );
}
