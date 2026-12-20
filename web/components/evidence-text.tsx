import { evidenceSections, normalizeEvidenceText } from "../lib/source-text";

export default function EvidenceText({ text, sections = false }: { text: string; sections?: boolean }) {
  if (!sections) return <p className="normalized-evidence">{normalizeEvidenceText(text)}</p>;
  return <div className="formatted-source">{evidenceSections(text).map((section, index) => <section key={index}><h4>{section.heading}</h4>{section.paragraphs.map((paragraph, part) => paragraph.startsWith("Clinical trial ·")
    ? <ul className="registry-facts" key={part}>{paragraph.split(/\s·\s/).filter(Boolean).map((fact, factIndex) => <li key={factIndex}>{fact}</li>)}</ul>
    : <p key={part}>{paragraph}</p>)}</section>)}</div>;
}
