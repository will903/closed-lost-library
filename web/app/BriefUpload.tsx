import { useRef, useState } from "react";
import type { Attachment, Brief } from "../lib/brief";
import { month, money, type Synced } from "./accounts";

export type BriefControls = {
  attachment?: Attachment;
  change: (file?: { brief: Brief; raw: string }) => Promise<void>;
};

function Content({ brief }: { brief: Brief }) {
  return (
    <div className="brief-text">
      {brief.blocks.map(({ kind, runs }, i) => {
        const Tag = kind === "heading" ? "h4" : "p";
        return (
          <Tag key={i}>
            {kind === "item" ? "• " : ""}
            {runs.map(({ text, strong, href }, j) => {
              const label = strong ? <strong>{text}</strong> : text;
              return href ? (
                <a
                  key={j}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {label}
                </a>
              ) : (
                <span key={j}>{label}</span>
              );
            })}
          </Tag>
        );
      })}
    </div>
  );
}

export default function BriefUpload({
  deal,
  attachment,
  change,
}: BriefControls & { deal: Synced }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState<{ brief: Brief; raw: string }>();
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  function open(remove: boolean) {
    setRemoving(remove);
    setPending(undefined);
    setError("");
    dialog.current?.showModal();
  }
  async function preview(file?: File) {
    setPending(undefined);
    setError("");
    if (!file) return;
    setBusy(true);
    try {
      const { parseBrief, maxBytes } = await import("../lib/brief");
      if (file.size > maxBytes) throw Error();
      const raw = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      setPending({ raw, brief: parseBrief(file.name, raw) });
    } catch {
      setError(
        "Choose a readable UTF-8 HTML or text file up to 250 KB. Empty or overly complex files cannot be attached.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function confirm() {
    if (busy || (!pending && !removing)) return;
    setBusy(true);
    try {
      await change(removing ? undefined : pending);
      dialog.current?.close();
      trigger.current?.focus({ preventScroll: true });
    } catch {
      setError(
        "Could not update this brief. Reload the opportunity and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="brief-upload">
      <div className="brief-bar">
        <span>{attachment ? "Uploaded brief" : "Opportunity attachment"}</span>
        <button ref={trigger} className="inline" onClick={() => open(false)}>
          {attachment ? "Replace brief" : "Upload brief"}
        </button>
        {attachment && (
          <button className="inline" onClick={() => open(true)}>
            Remove
          </button>
        )}
      </div>
      {attachment && (
        <details className="canvas-panel" open key={attachment.uploaded}>
          <summary>{attachment.name}</summary>
          <div className="canvas-content">
            <small>
              Uploaded{" "}
              {new Date(attachment.uploaded).toLocaleDateString("en-US")} ·{" "}
              {month(deal)} only · Separate from CRM evidence
            </small>
            <Content brief={attachment} />
          </div>
        </details>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="brief-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          setPending(undefined);
          dialog.current?.querySelector("form")?.reset();
        }}
      >
        <div className="between">
          <h2 id="brief-title">
            {removing
              ? "Remove uploaded brief?"
              : attachment
                ? "Replace uploaded brief"
                : "Upload deal brief"}
          </h2>
          <button
            className="plain"
            aria-label="Close"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        <p>
          <strong>{deal.name}</strong>
          <br />
          {month(deal)} · {money(deal.amount, deal.currency)} · {deal.category}
        </p>
        <form
          className="organizer"
          onSubmit={(e) => {
            e.preventDefault();
            void confirm();
          }}
        >
          {removing ? (
            <div className="context">
              Remove {attachment?.name} from this opportunity? The historical
              summary stays unchanged.
            </div>
          ) : (
            <>
              <label>
                HTML or plain text · up to 250 KB
                <input
                  type="file"
                  disabled={busy}
                  accept=".html,.htm,.txt"
                  onChange={(e) => preview(e.target.files?.[0])}
                />
              </label>
              <small>
                Use fictional data only. The cleaned brief is saved locally for
                this opportunity and excluded from AI drafts.
              </small>
              {pending && (
                <>
                  <div className="brief-preview">
                    <strong>Preview · {pending.brief.name}</strong>
                    <Content brief={pending.brief} />
                  </div>
                  {attachment && (
                    <div className="context">
                      This will replace {attachment.name}.
                    </div>
                  )}
                </>
              )}
            </>
          )}
          {error && <div role="alert">{error}</div>}
          <div className="flex">
            <button
              type="submit"
              className="btn primary"
              disabled={busy || (!removing && !pending)}
            >
              {busy
                ? "Working…"
                : removing
                  ? "Remove brief"
                  : attachment
                    ? "Replace attachment"
                    : "Attach brief"}
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
