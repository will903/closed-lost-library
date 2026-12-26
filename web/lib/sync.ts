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
    total?: number;
    paging?: { next: { after: string } };
  };
};
export function sync(source: Source, email: string, reason: string) {
  const owners = source.owners.filter(
    (o) => !o.archived && o.email.toLowerCase() === email.toLowerCase(),
  );
  if (owners.length !== 1) throw Error("Owner not found or ambiguous");
  const owner = owners[0];
  const pipelines = new Map(
    source.pipelines.map((p) => [
      p.id,
      {
        label: p.label,
        lost: new Set(
          p.stages
            .filter(
              (s) =>
                s.metadata.isClosed === "true" &&
                /^0(?:\.0+)?$/.test(s.metadata.probability?.trim()),
            )
            .map((s) => s.id),
        ),
      },
    ]),
  );
  if (pipelines.size !== source.pipelines.length)
    throw Error("Duplicate pipeline");
  const stages = [
    ...new Set([...pipelines.values()].flatMap((p) => [...p.lost])),
  ];
  if (!stages.length) throw Error("No lost stages");
  const rows = new Map<string, Row>();
  const seen = new Set<string>();
  let after: string | undefined;
  let total: number | undefined;
  let received = 0;
  const limit = 200,
    maximum = 10000;
  do {
    const page = source.search({ owner: owner.id, stages, after, limit });
    received += page.results.length;
    if (page.results.length > limit || received > maximum)
      throw Error("Search limit exceeded");
    if (page.total !== undefined) {
      if (
        !Number.isSafeInteger(page.total) ||
        page.total < 0 ||
        page.total > maximum ||
        (total !== undefined && total !== page.total)
      )
        throw Error("Unstable search total");
      total = page.total;
    }
    for (const { id, properties: p } of page.results) {
      const pipeline = pipelines.get(p.pipeline);
      if (
        !pipeline ||
        p.hubspot_owner_id !== owner.id ||
        !pipeline.lost.has(p.dealstage)
      )
        continue;
      if (
        !id?.trim() ||
        !p.dealname?.trim() ||
        !p.closedate ||
        !Number.isFinite(Date.parse(p.closedate))
      )
        throw Error("Incomplete deal");
      const raw = p.amount?.trim();
      const value =
        raw && /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : NaN;
      const categoryOnly = reason === "loss_category";
      const narrative = p[categoryOnly ? "closed_lost_reason" : reason]?.trim();
      rows.set(id, {
        id,
        name: p.dealname,
        date: new Date(p.closedate).toISOString().slice(0, 10),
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
    if (page.paging?.next) {
      if (
        typeof after !== "string" ||
        !after.trim() ||
        seen.has(after) ||
        !page.results.length ||
        received >= maximum
      )
        throw Error("Invalid search cursor");
      seen.add(after);
    }
  } while (after);
  if (total !== undefined && rows.size !== total)
    throw Error("Incomplete search results");
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
}
