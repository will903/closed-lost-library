import { useState, useRef } from "react";
import { readCsv, matchCompany, type ResearchMap } from "../lib/clay";
export default function ClayImport({
  accounts,
  save,
}: {
  accounts: { name: string; company: string }[];
  save: (
    rows: Omit<ResearchMap[string][number], "imported">[],
  ) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<
    ReturnType<typeof readCsv> & { source: string }
  >();
  const [name, setName] = useState(0),
    [field, setField] = useState(1),
    [choices, setChoices] = useState<Record<number, string>>({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const preview =
    file?.rows.map((row, i) => ({
      company: choices[i] ?? matchCompany(row[name], accounts),
      source: file.source,
      field: file.fields[field],
      text: row[field].trim(),
    })) ?? [];
  const selected = preview.filter(
    (r) => r.company && r.text && r.text.length <= 4000,
  );
  async function load(f?: File) {
    setFile(undefined);
    setChoices({});
    setError("");
    if (!f) return;
    setBusy(true);
    try {
      if (f.size > 1000000 || !f.name.toLowerCase().endsWith(".csv"))
        throw Error();
      const data = readCsv(await f.text());
      const col = Math.max(
        0,
        data.fields.findIndex((s) => /^company( name)?$|^account$/i.test(s)),
      );
      setName(col);
      const research = data.fields.findIndex((s) =>
        /^research$|^summary$/i.test(s),
      );
      setField(
        research >= 0 && research !== col ? research : col === 0 ? 1 : 0,
      );
      setFile({ ...data, source: f.name });
    } catch {
      setError(
        "Choose a valid CSV under 1 MB with 2–80 unique column names and 1–200 data rows.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="inline"
        onClick={() => dialog.current?.showModal()}
      >
        Import Clay research
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="clay-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          setFile(undefined);
          setError("");
          dialog.current?.querySelector("form")?.reset();
        }}
      >
        <div className="between">
          <h2 id="clay-title">Import Clay research</h2>
          <button
            className="plain"
            disabled={busy}
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        <p>
          Use fictional data only. Confirmed research is saved locally across
          the account’s opportunities and survives sync. CRM records stay
          unchanged.
        </p>
        <form
          className="organizer"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || !selected.length || name === field) return;
            setBusy(true);
            try {
              await save(selected);
              dialog.current?.close();
            } catch {
              setError("Import failed. Check the file and try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Clay CSV · up to 200 rows
            <input
              disabled={busy}
              type="file"
              accept=".csv"
              onChange={(e) => load(e.target.files?.[0])}
            />
          </label>
          {file && (
            <>
              {["Company column", "Research column"].map((label, i) => (
                <label key={label}>
                  {label}
                  <select
                    disabled={busy}
                    value={i ? field : name}
                    onChange={(e) => {
                      if (i) setField(+e.target.value);
                      else {
                        setName(+e.target.value);
                        setChoices({});
                      }
                    }}
                  >
                    {file.fields.map((s, j) => (
                      <option key={j} value={j}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              {name === field ? (
                <p role="alert">Choose two different columns.</p>
              ) : (
                <>
                  <div role="status">
                    <strong>
                      {selected.length} ready ·{" "}
                      {preview.length - selected.length} skipped
                    </strong>
                    <p>
                      Unique company names match automatically. Check each match
                      or choose an account below. Only the selected research
                      column and its source are imported.
                    </p>
                  </div>
                  {preview.map((r, i) => (
                    <div className="clay-row" key={i}>
                      <strong>
                        {i + 1} · {file.rows[i][name] || "No company name"}
                      </strong>
                      {!r.text || r.text.length > 4000 ? (
                        <p>
                          Skipped · Research must contain 1–4,000 characters.
                        </p>
                      ) : (
                        <>
                          <p>{r.text}</p>
                          <label>
                            Match account
                            <select
                              disabled={busy}
                              value={r.company}
                              onChange={(e) =>
                                setChoices({ ...choices, [i]: e.target.value })
                              }
                            >
                              <option value="">Skip row</option>
                              {accounts.map((a) => (
                                <option key={a.company} value={a.company}>
                                  {a.name} · {a.company}
                                </option>
                              ))}
                            </select>
                          </label>
                        </>
                      )}
                    </div>
                  ))}
                  <button
                    disabled={busy || !selected.length}
                    className="btn primary"
                  >
                    {busy
                      ? "Saving…"
                      : "Import " +
                        selected.length +
                        (selected.length === 1 ? " row" : " rows")}
                  </button>
                </>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </form>
      </dialog>
    </>
  );
}
