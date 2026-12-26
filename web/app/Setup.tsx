import { demoOwner } from "../lib/fixture";
import Link from "next/link";
import type { Settings } from "../lib/store";
type Props = {
  email?: string;
  consent?: string;
  settings?: Settings;
  reasons: Record<string, string>;
  blocks: Record<string, string>;
  roles: string[];
  scopes: string[];
};
export default function Setup({
  email,
  consent,
  settings,
  reasons,
  blocks,
  roles,
  scopes,
}: Props) {
  if (!email)
    return (
      <main className="signin">
        <form action="/connect" method="post">
          {consent ? (
            <>
              <h1>Review access</h1>
              <p>
                Simulated HubSpot authorization for{" "}
                <strong>{demoOwner.email}</strong>. Only fictional records will
                be used.
              </p>
              <div className="facts">
                <div>
                  <strong>Read deals</strong>Names, amounts, dates, pipelines
                  and loss reasons.
                </div>
                <div>
                  <strong>Read owners</strong>Identify the deals assigned to
                  your account.
                </div>
                <div>
                  <strong>Read contacts and activity</strong>Associated
                  contacts, logged email dates, meetings and calls.
                </div>
              </div>
              <details>
                <summary>Read-only permissions</summary>
                {scopes.map((scope) => (
                  <div key={scope}>{scope}</div>
                ))}
              </details>
              <input type="hidden" name="state" value={consent} />
              <button name="action" value="allow" className="primary">
                Allow demo access
              </button>{" "}
              <button name="action" value="deny" className="cancel-access">
                Cancel
              </button>
            </>
          ) : (
            <>
              <h1>Welcome back</h1>
              <p>Sign in to your account to continue</p>
              <button name="action" value="start" className="primary">
                <svg
                  aria-hidden="true"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path
                    d="M4 4l11 9m1-1V4m-1 11-6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.3"
                  />
                  <circle cx="4" cy="4" r="3" />
                  <circle cx="16" cy="3" r="2.4" />
                  <circle cx="9" cy="21" r="2.2" />
                  <circle
                    cx="16"
                    cy="14"
                    r="4.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                  />
                </svg>
                Sign in with HubSpot
              </button>
              <small>Demo only · Uses a fictional HubSpot account</small>
            </>
          )}
        </form>
      </main>
    );
  return (
    <main className="setup">
      <aside className="rail">
        <div className="eyebrow">Library setup</div>
        {["Sign in", "Review access", "Choose settings"].map((label, i) => (
          <div key={label} aria-current={i === 2 ? "step" : undefined}>
            <span>0{i + 1}</span>
            {label}
          </div>
        ))}
      </aside>
      <form action="/connect" method="post" className="section">
        <div className="eyebrow">Step 03 / 03</div>
        <h2>Choose settings</h2>
        <p>
          Sync closed-lost deals owned by <strong>{email}</strong>.
        </p>
        <div className="fields">
          <label>
            Loss reason
            <select name="reason" defaultValue={settings?.reason}>
              {Object.entries(reasons).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Do-not-contact property
            <select name="blocked" defaultValue={settings?.blocked}>
              {Object.entries(blocks).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <fieldset>
          <legend>Buyer roles</legend>
          {roles.map((role) => (
            <label key={role}>
              <input
                type="checkbox"
                name="roles"
                value={role}
                defaultChecked={!settings || settings.roles.includes(role)}
              />
              {role}
            </label>
          ))}
        </fieldset>
        <p>
          The demo uses fictional contacts, email dates and meetings. Restricted
          contact details stay hidden.
        </p>
        <button className="action primary" name="action" value="setup">
          Save and sync deals
        </button>
        {settings && (
          <Link className="cancel" href="/">
            Cancel
          </Link>
        )}
        <details>
          <summary>Disconnect and delete local data</summary>
          <p>
            This removes the connection, settings, deals, account statuses,
            tags, next-step dates, notes, saved filters, reviewed drafts, Clay
            research and uploaded briefs from this computer.
          </p>
          <button className="action" name="action" value="clear">
            Delete local data
          </button>
        </details>
      </form>
    </main>
  );
}
