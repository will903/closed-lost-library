import { parse } from "csv-parse/browser/esm/sync";

export type Research = {
  company: string;
  source: string;
  field: string;
  text: string;
  imported: string;
};
export type ResearchMap = Record<string, Research[]>;
export function readCsv(raw: string) {
  const rows: string[][] = parse(raw, {
    bom: true,
    skip_empty_lines: true,
    trim: true,
    max_record_size: 32000,
  });
  const fields = rows.shift()?.map((s) => s.trim()) ?? [];
  if (
    fields.length < 2 ||
    fields.length > 80 ||
    fields.some((s) => !s || s.length > 120) ||
    new Set(fields.map((s) => s.toLowerCase())).size !== fields.length ||
    !rows.length ||
    rows.length > 200
  )
    throw Error();
  return { fields, rows };
}
export function matchCompany(
  input: string,
  accounts: { company: string; name: string }[],
) {
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  const matches = new Set(
    accounts
      .filter((a) => norm(input) && norm(a.name) === norm(input))
      .map((a) => a.company),
  );
  return matches.size === 1 ? [...matches][0] : "";
}
export function validateResearch(items: unknown, eligible: Set<string>) {
  if (!Array.isArray(items) || !items.length || items.length > 200)
    throw Error();
  const imported = new Date().toISOString();
  return items.map(({ company, source, field, text }) => {
    if (
      !eligible.has(company) ||
      [source, field, text].some((x) => typeof x !== "string" || !x.trim()) ||
      source.length > 255 ||
      field.length > 120 ||
      text.length > 4000
    )
      throw Error();
    return { company, source, field, text, imported } as Research;
  });
}
