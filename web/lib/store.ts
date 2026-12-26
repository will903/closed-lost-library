import type { Change, Organization, Filters } from "./organization";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";

export type Settings = { reason: string; blocked: string; roles: string[] };
export type Grant = {
  access_token: string;
  refresh_token: string;
  expires: number;
  email: string;
};
export type Session = {
  grant?: Grant;
  pending?: { state: string; expires: number; code?: string };
  settings?: Settings;
  synced?: string;
};
export type Row = {
  activity?: import("./activity").ActivitySnapshot;
  id: string;
  name: string;
  date: string;
  category: string;
  loss: string;
  amount: number | null;
  currency?: string;
  categoryOnly?: boolean;
  pipeline: string;
  owner: string;
};

export function openStore(file = ".local/library.sqlite") {
  if (file !== ":memory:")
    mkdirSync(".local", { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS reviewed_drafts(user TEXT,deal TEXT,data TEXT NOT NULL,PRIMARY KEY(user,deal));
 CREATE TABLE IF NOT EXISTS account_plans(user TEXT,company TEXT,data TEXT NOT NULL,PRIMARY KEY(user,company));
 CREATE TABLE IF NOT EXISTS opportunity_notes(user TEXT,deal TEXT,body TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS library_filters(user TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS deals(id TEXT PRIMARY KEY, data TEXT NOT NULL);`);
  return {
    close: () => db.close(),
    read(): Session {
      const row = db.prepare("SELECT data FROM settings WHERE id=1").get();
      return row ? JSON.parse(String(row.data)) : {};
    },
    deals(): Row[] {
      return db
        .prepare("SELECT data FROM deals ORDER BY rowid")
        .all()
        .map((x) => JSON.parse(String(x.data)));
    },
    organization(
      user: string,
      eligible: Map<string, string>,
      defaults: Filters,
    ): Organization {
      const plans: Organization["plans"] = {},
        notes: Organization["notes"] = {};
      const companies = new Set(eligible.values());
      for (const row of db
        .prepare("SELECT company,data FROM account_plans WHERE user=?")
        .all(user)) {
        const key = String(row.company);
        if (companies.has(key)) plans[key] = JSON.parse(String(row.data));
      }
      for (const row of db
        .prepare(
          "SELECT deal,body,created FROM opportunity_notes WHERE user=? ORDER BY rowid",
        )
        .all(user)) {
        const key = String(row.deal);
        if (eligible.has(key))
          (notes[key] ??= []).push({
            text: String(row.body),
            date: String(row.created),
          });
      }
      const filter = db
        .prepare("SELECT data FROM library_filters WHERE user=?")
        .get(user);
      return {
        plans,
        notes,
        filters: filter ? JSON.parse(String(filter.data)) : defaults,
      };
    },
    organize(user: string, eligible: Map<string, string>, change: Change) {
      if (change.kind === "filters") {
        db.prepare("INSERT OR REPLACE INTO library_filters VALUES(?,?)").run(
          user,
          JSON.stringify(change.value),
        );
        return;
      }
      const company = eligible.get(change.id);
      if (!company) throw Error("Opportunity unavailable");
      if (change.kind === "plan")
        db.prepare("INSERT OR REPLACE INTO account_plans VALUES(?,?,?)").run(
          user,
          company,
          JSON.stringify(change.value),
        );
      else
        db.prepare("INSERT INTO opportunity_notes VALUES(?,?,?,?)").run(
          user,
          change.id,
          change.value,
          new Date().toLocaleString("en-US"),
        );
    },
    save(session: Session, rows?: Row[]) {
      db.exec("BEGIN IMMEDIATE");
      try {
        if (rows) {
          db.exec("DELETE FROM deals");
          const insert = db.prepare("INSERT INTO deals VALUES(?,?)");
          for (const row of rows) insert.run(row.id, JSON.stringify(row));
        }
        db.prepare("INSERT OR REPLACE INTO settings VALUES(1,?)").run(
          JSON.stringify(session),
        );
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    draft(
      user: string,
      id: string,
    ): import("./drafts").StoredDraft | undefined {
      const row = db
        .prepare("SELECT data FROM reviewed_drafts WHERE user=? AND deal=?")
        .get(user, id);
      return row ? JSON.parse(String(row.data)) : undefined;
    },
    saveDraft(user: string, id: string, value: import("./drafts").StoredDraft) {
      db.prepare("INSERT OR REPLACE INTO reviewed_drafts VALUES(?,?,?)").run(
        user,
        id,
        JSON.stringify(value),
      );
    },
    removeDraft(user: string, id: string) {
      db.prepare("DELETE FROM reviewed_drafts WHERE user=? AND deal=?").run(
        user,
        id,
      );
    },
    clear() {
      db.exec(
        "BEGIN IMMEDIATE; DELETE FROM reviewed_drafts; DELETE FROM account_plans; DELETE FROM opportunity_notes; DELETE FROM library_filters; DELETE FROM deals; DELETE FROM settings; COMMIT; VACUUM",
      );
    },
  };
}
