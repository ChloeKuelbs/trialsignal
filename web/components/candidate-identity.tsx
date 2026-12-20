import { candidateCompany } from "../lib/candidate-company";
import type { EvidenceSource } from "../lib/research-session";

type Props = {
  row: Parameters<typeof candidateCompany>[0]; sources: EvidenceSource[];
  onInspect: () => void; compact?: boolean;
};
export default function CandidateIdentity({ row, sources, onInspect, compact = false }: Props) {
  const company = candidateCompany(row, sources);
  const sourceNumber = sources.findIndex(source => source.url === company.url)+1;
  return <span className={`candidate-identity ${compact ? "compact" : ""}`}><strong>{row.candidate}</strong><span className="candidate-company" title={company.quote || undefined}>{company.label}{sourceNumber > 0 && <a href={`#evidence-${sourceNumber}`} onClick={event => { event.stopPropagation(); onInspect(); }} aria-label={`Inspect company evidence for ${row.candidate}`}> [{sourceNumber}]</a>}</span></span>;
}
