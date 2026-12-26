import { useEffect, useRef } from "react";
import {
  blankFilters,
  blankPlan,
  statuses,
  type Change,
  type Organization,
} from "../lib/organization";
import type { Synced } from "./accounts";

export default function Organizer({
  deal,
  accounts,
  data,
  close,
  save,
  saving,
  error,
}: {
  deal?: Synced;
  accounts: Synced[];
  data: Organization;
  close: () => void;
  save: (change: Change) => void;
  saving: boolean;
  error: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, []);
  const f = data.filters,
    plan = deal ? (data.plans[deal.company] ?? blankPlan) : blankPlan;
  const reasons = new Set(accounts.map((d) => d.category)),
    tags = new Set(Object.values(data.plans).flatMap((p) => p.tags));
  if (f.tag) tags.add(f.tag);
  if (f.reason) reasons.add(f.reason);
  return (
    <dialog ref={ref} aria-labelledby="organizer-title" onClose={close}>
      <div className="between">
        <h2 id="organizer-title">
          {deal ? "Organize account" : "Filter accounts"}
        </h2>
        <button className="plain" aria-label="Close" onClick={close}>
          ×
        </button>
      </div>
      <p>
        {deal
          ? deal.name + " · Applies to all opportunities."
          : "Show companies with an opportunity matching all selected filters."}
      </p>
      <form
        className="organizer"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget),
            get = (key: string) => String(form.get(key) ?? "").trim();
          if (deal)
            save({
              kind: "plan",
              id: deal.id,
              value: {
                status: get("status"),
                tags: get("tags").split(","),
                next: get("next"),
              },
            });
          else
            save({
              kind: "filters",
              value: {
                status: get("status"),
                reason: get("reason"),
                tag: get("tag"),
                from: get("from"),
                to: get("to"),
                min: get("min"),
                max: get("max"),
              },
            });
        }}
      >
        <label>
          Status
          <select name="status" defaultValue={deal ? plan.status : f.status}>
            <option value="">{deal ? "Unassigned" : "All statuses"}</option>
            {!deal && <option>Unassigned</option>}
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {deal ? (
          <>
            <label>
              Tags
              <input
                name="tags"
                placeholder="Separate tags with commas"
                defaultValue={plan.tags.join(", ")}
              />
              <small>Up to 20 tags, 40 characters each.</small>
            </label>
            <label>
              Next-step date
              <input name="next" type="date" defaultValue={plan.next} />
            </label>
            <small>Saved on this computer only. HubSpot stays unchanged.</small>
          </>
        ) : (
          <>
            <label>
              Loss reason
              <select name="reason" defaultValue={f.reason}>
                <option value="">All reasons</option>
                {[...reasons].sort().map((reason) => (
                  <option key={reason}>{reason}</option>
                ))}
              </select>
            </label>
            <label>
              Tag
              <select name="tag" defaultValue={f.tag}>
                <option value="">All tags</option>
                {[...tags].sort().map((tag) => (
                  <option key={tag}>{tag}</option>
                ))}
              </select>
            </label>
            <div className="range">
              <label>
                Closed from
                <input type="date" name="from" defaultValue={f.from} />
              </label>
              <label>
                Closed through
                <input type="date" name="to" defaultValue={f.to} />
              </label>
            </div>
            <div className="range">
              <label>
                Min amount (USD)
                <input
                  type="number"
                  min="0"
                  step="any"
                  name="min"
                  defaultValue={f.min}
                />
              </label>
              <label>
                Max amount (USD)
                <input
                  type="number"
                  min="0"
                  step="any"
                  name="max"
                  defaultValue={f.max}
                />
              </label>
            </div>
            <small>
              Amount filters exclude deals with an unknown total. Filters stay
              active until cleared.
            </small>
          </>
        )}
        {error && <div role="alert">{error}</div>}
        <div className="flex">
          <button className="btn primary" disabled={saving}>
            {saving ? "Saving…" : deal ? "Save changes" : "Apply filters"}
          </button>
          {!deal && (
            <button
              type="button"
              className="plain"
              disabled={saving}
              onClick={() => save({ kind: "filters", value: blankFilters })}
            >
              Clear filters
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
