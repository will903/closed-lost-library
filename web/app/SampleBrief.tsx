import { DraftText } from "./Drafting";
import { lossText, lossLabel, lossEvidence, speaker } from "./accounts";
import { useRef } from "react";
import { money, month, type Synced } from "./accounts";
export default function SampleBrief({
  d,
  compare,
}: {
  d: Synced;
  compare: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  function toggle(open: boolean) {
    root.current?.querySelectorAll("details").forEach((el) => (el.open = open));
  }
  const s = d.sample,
    { buyer } = lossEvidence(d);
  return (
    <div ref={root}>
      <p className="canvas-intro">
        Historical deal brief · Summary of dated sample records.{" "}
        <button className="inline" onClick={compare}>
          View evidence
        </button>
      </p>
      <div className="canvas-toolbar">
        <button onClick={() => toggle(true)}>Expand all sections</button>
        <button onClick={() => toggle(false)}>Collapse all sections</button>
      </div>
      {["Overview", "What we know", "Pricing"].map((label, i) => (
        <details className="canvas-panel" key={label} open={i === 0}>
          <summary>
            0{i + 1} / {label}
          </summary>
          <div className="canvas-content">
            <h4>{label}</h4>
            {i === 0 ? (
              <>
                <h5>Deal status</h5>
                <DraftText section="Outcome">
                  <p>
                    {buyer?.summary} HubSpot · {d.date} · {lossLabel(d)} ·{" "}
                    {lossText(d)}
                  </p>
                </DraftText>
                <div className="hub-split">
                  <div>
                    <h5>Pain points</h5>
                    <DraftText section="Pain points">
                      <p>{s.pain}</p>
                    </DraftText>
                    <h5>Buyer objective</h5>
                    <p>{s.need}</p>
                  </div>
                  <div>
                    <h5>People and decision</h5>
                    <p>
                      {buyer
                        ? speaker(d, buyer) +
                          " · " +
                          buyer.date +
                          " · " +
                          buyer.quote
                        : s.people
                            .map((p) => p.name + " · " + p.role)
                            .join("; ") || "No verified contact records."}
                    </p>
                  </div>
                </div>
              </>
            ) : i === 1 ? (
              <>
                <h5>Historical evidence</h5>
                <DraftText section="Technology" />
                {s.calls.map((call) => (
                  <p key={call.date}>
                    {call.date} · {call.text}
                  </p>
                ))}
                <h5>Scope at evaluation</h5>
                <p>{s.need}</p>
              </>
            ) : (
              <>
                <h5>HubSpot deal amount</h5>
                <p>
                  {money(d.amount, d.currency)}
                  {d.amount != null && Number.isFinite(d.amount)
                    ? d.currency === "USD"
                      ? " USD total"
                      : " total"
                    : ""}
                </p>
                {s.annual != null ? (
                  <div className="hub-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Term</th>
                          <th>Payment</th>
                          <th>Annual fee</th>
                          <th>Conditions</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>24 months</td>
                          <td>Annual</td>
                          <td>{money(s.annual, "USD")} USD</td>
                          <td>Web and café sales</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>Contract term and billing cadence are unconfirmed.</p>
                )}
              </>
            )}
          </div>
        </details>
      ))}
      <div className="canvas-source-foot">
        {d.name} · {month(d)} evaluation · Internal only
      </div>
    </div>
  );
}
