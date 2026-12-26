import type { Row } from "./store";
type Deal = {
  id: string;
  properties: {
    hubspot_owner_id: string;
    dealstage: string;
    pipeline: string;
    dealname: string;
    closedate: string;
    amount?: string;
    category: string;
    [key: string]: string | undefined;
  };
};
export type Filter = {
  owner: string;
  stages: string[];
  after?: string;
  limit: number;
};
export type Source = {
  owners: { id: string; email: string; name: string; archived: boolean }[];
  pipelines: {
    id: string;
    label: string;
    stages: {
      id: string;
      metadata: { isClosed: string; probability: string };
    }[];
  }[];
  search: (filter: Filter) => {
    results: Deal[];
    paging?: { next: { after: string } };
  };
};
export function sync(source: Source, email: string, reason: string) {
  const owners = source.owners.filter(
    (o) => !o.archived && o.email.toLowerCase() === email.toLowerCase(),
  );
  if (owners.length !== 1) throw Error("Owner not found or ambiguous");
  const owner = owners[0];
  const stages = source.pipelines.flatMap((p) =>
    p.stages
      .filter(
        (s) =>
          s.metadata.isClosed === "true" &&
          Number(s.metadata.probability) === 0,
      )
      .map((s) => s.id),
  );
  if (!stages.length) throw Error("No lost stages");
  const rows = new Map<string, Row>();
  const seen = new Set<string>();
  let after: string | undefined;
  do {
    const page = source.search({ owner: owner.id, stages, after, limit: 200 });
    for (const { id, properties: p } of page.results) {
      const pipeline = source.pipelines.find((x) => x.id === p.pipeline);
      if (
        !pipeline ||
        p.hubspot_owner_id !== owner.id ||
        !stages.includes(p.dealstage) ||
        !pipeline.stages.some((s) => s.id === p.dealstage)
      )
        continue;
      const raw = p.amount?.trim();
      const value =
        raw && /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : NaN;
      const categoryOnly = reason === "loss_category";
      const narrative = p[categoryOnly ? "closed_lost_reason" : reason]?.trim();
      rows.set(id, {
        id,
        name: p.dealname,
        date: p.closedate,
        owner: owner.name,
        pipeline: pipeline.label,
        amount: Number.isFinite(value) ? value : null,
        ...(p.deal_currency_code ? { currency: p.deal_currency_code } : {}),
        categoryOnly,
        category: p.category || "Not recorded",
        loss: narrative || "No written loss reason available.",
      });
    }
    after = page.paging?.next.after;
    if (after && seen.has(after)) throw Error("Repeated cursor");
    if (after) seen.add(after);
  } while (after);
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
}
