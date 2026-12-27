# Closed-lost account library

Explore lost sales opportunities, compare the CRM explanation with dated buyer evidence, and organize follow-up on your computer.

**This is a local demo with fictional data.** HubSpot sign-in, CRM sync, source checks and recording access are simulated. You do not need a HubSpot account, API key or paid service to try it. Do not enter real customer data.

## Run the demo

Install [Node.js 24 LTS](https://nodejs.org/) with npm. Check that `node --version` reports 24 or newer. Use a current desktop browser.

1. Download the repository ZIP from GitHub using **Code → Download ZIP** and extract it, or clone the repository.
2. Open a terminal in the extracted repository folder containing this README.
3. Run these commands in order.

```sh
cd web
npm ci
npm run dev
```

The first installation needs internet access. When the terminal says Ready, open [http://127.0.0.1:3000](http://127.0.0.1:3000). If that port is busy, use the local address printed by the server. Keep the terminal open.

4. Choose **Sign in with HubSpot**, then **Allow demo access**. This stays inside the demo.
5. Keep the default mappings and choose **Save and sync deals**. Expect 10 opportunities across 8 companies.

Stop the server with Ctrl+C. To return, run `npm run dev` from the same `web` folder. You only need to repeat `npm ci` after dependency changes or when installing a fresh copy.

## Try the records

- Open **Harbor Lane Coffee**. Compare the June buyer clarification with the CRM loss note. Switch opportunities to see the October and April evaluations. Searching for **Priya Raman** finds April.
- Open **Juniper & Vale** to see a completed search with no matching meetings. **Lantern Health Partners** shows unchecked history.
- Use **Organize account** to set a status, tags and next-step date across a company. **Add a note** saves your interpretation for one opportunity. **Filters** stays active until cleared.
- **Import Clay research** accepts fictional CSVs up to 1 MB and 200 rows. Choose the company and research columns, check matches and confirm. Each import adds rows across the matched account’s opportunities. Research stays local through reloads and sync.
- **Deal brief → Upload brief** accepts fictional UTF-8 HTML or plain text up to 250 KB. Review the cleaned preview before attaching it. One attachment per opportunity survives sync. Replace or remove it in the same section. Only the filename, upload time and cleaned content are kept. Scripts, images, styles and unsupported links are removed. Uploaded text is searchable and excluded from AI drafts.
- **Sync library** replaces the simulated CRM snapshots. Local organization, notes and reviewed drafts survive. **Refresh deal** and **Refresh selected deals** simulate separate evidence checks. Those checks and review flags reset on reload.
- **Company contacts** shows when contacts were last synced. **Sync now** there does the same as **Sync library** and keeps the account open. Sync again before contacting anyone, because a new opt-out can take a few minutes to appear.

## Local data and reset

The server listens on the loopback interface. Use it on a trusted computer only. It has no separate user login and is unsuitable for public hosting. Anyone with access to the local app or its files may read the demo data.

SQLite stores the library in `web/.local/library.sqlite`. Keep that directory private and out of version control. **Settings → Disconnect and delete local data → Delete local data** removes the connection, synced records, notes, organization, filters, Clay research, uploaded briefs and drafts. This cannot be undone. Sign in again to start over.

## Optional drafting

AI drafting starts off. Open **AI drafting · Off** on an account and choose **Offline preview** for a local excerpt-based example. Expand each citation to inspect the dated record. Edit or remove statements before saving. Review all claims yourself. A valid citation does not guarantee an accurate interpretation.

To try live drafting, install the [Codex CLI](https://developers.openai.com/codex/cli/) on your PATH and supply your own OpenAI API key through the server environment variable `CODEX_API_KEY` before starting the server. Keep the key out of source files, screenshots and Git. This integration uses an isolated Codex process and does not reuse your usual connected tools.

Review **View input records** before enabling drafting for the session. **Generate with Codex** sends those records, including speaker names and CRM text, to OpenAI and may incur API charges. Turn off the checkbox or reload to disable generation. Saved drafts remain local. Live generation and real CRM connections have not been verified.

## Troubleshooting and checks

- If Node reports a missing SQLite module or unsupported syntax, check your Node version in the same terminal and reinstall dependencies with `npm ci`.
- If npm cannot find the package manifest, check that the terminal is in `web`.
- If accounts appear missing, clear search and filters, then choose **Sync library**.

To verify the installation, stop the development server and run the following from `web`.

```sh
npm run lint
npm test
npm run build
npm start
```

The last command serves the production build locally. Stop it with Ctrl+C.

## Offline end-to-end check

With Google Chrome installed and the production build complete, run `npm run verify:offline` from `web`. Chrome is only required for this automated check. The command starts a temporary loopback server on an available port with an isolated SQLite database and fresh browser profiles. It blocks external page requests, disables live drafting and checks the fictional workflow at 1360 and 390 pixels. The temporary server and database are removed when the run finishes.

Use `npm run verify:offline -- --capture` to keep screenshots in a new temporary folder. The printed path identifies the folder. Neither command connects to a HubSpot account or verifies live permissions.

The demo checks the search total against eligible results before saving a new snapshot. If the source reports inconsistent totals, an invalid cursor or more than 10,000 matches, sync stops and the previous snapshot stays available.
