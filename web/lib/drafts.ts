import type { Row } from "./store";
import type { Sample } from "../app/accounts";

export const sections = ["Outcome", "Pain points", "Technology"] as const;
export type Section = (typeof sections)[number];
export type Evidence = {
  id: string;
  date: string;
  label: string;
  text: string;
  sections: Section[];
};
export type Claim = { section: Section; text: string; source: string };
export type Draft = {
  provider: "preview" | "codex";
  claims: Claim[];
  edited: boolean;
};
export type StoredDraft = { draft: Draft; records: Evidence[] };
export function evidence(row: Row, sample?: Sample): Evidence[] {
  const result: Evidence[] = [];
  const date = new Date(row.date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  function add(
    key: string,
    date: string,
    label: string,
    text: string,
    sections: Section[],
  ) {
    if (!text.trim() || !Number.isFinite(Date.parse(date))) return;
    const redact = (s: string) =>
      s
        .replace(/[\w.+-]+@[\w.-]+\.[a-z]+/gi, "[email withheld]")
        .replace(/(?:\+?\d[\s().-]*){10,15}/g, "[phone withheld]");
    result.push({
      id: row.id + "/" + key,
      date,
      label: redact(label),
      text: redact(text),
      sections,
    });
  }
  const buyers =
    sample?.clarifications
      ?.filter(
        (e) => e.dealId === row.id && e.fact === "loss" && e.period === date,
      )
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date)) ?? [];
  for (const e of buyers) {
    const speaker =
      e.speaker ||
      row.activity?.people.find((p) => p.id === e.speakerId)?.name ||
      "Speaker unconfirmed";
    add(e.record, e.date, "Buyer note · " + speaker, e.quote, ["Outcome"]);
  }
  if (
    row.loss?.trim() &&
    row.loss !== row.category &&
    !/^No (written loss reason|reason recorded)/.test(row.loss)
  )
    add("crm", date, "CRM loss note · " + row.category, row.loss, ["Outcome"]);
  for (const note of sample?.draftNotes ?? [])
    add(note.id, note.date, "Evaluation note", note.text, [note.section]);
  for (const meeting of row.activity?.calls ?? []) {
    if (
      meeting.restricted ||
      !meeting.id ||
      !meeting.id.startsWith(row.id + "-")
    )
      continue;
    add(meeting.id, meeting.date, meeting.title, meeting.text, [
      "Outcome",
      "Pain points",
      "Technology",
    ]);
  }
  return result;
}
export function preview(records: Evidence[]): Claim[] {
  return records
    .filter((r) => r.sections.length === 1)
    .map((r) => ({
      section: r.sections[0],
      source: r.id,
      text: r.label.startsWith("Buyer note")
        ? r.label.slice("Buyer note · ".length) + " said, “" + r.text + "”"
        : r.text,
    }));
}
export function checkClaims(value: unknown, records: Evidence[]): Claim[] {
  if (!Array.isArray(value) || !value.length || value.length > 12)
    throw Error("No usable claims");
  return value.map(({ section, text, source }) => {
    const record = records.find((r) => r.id === source);
    if (
      !record ||
      !record.sections.includes(section) ||
      typeof text !== "string" ||
      !text.trim() ||
      text.length > 500
    )
      throw Error("Invalid citation");
    return { section, source, text: text.trim() };
  });
}
