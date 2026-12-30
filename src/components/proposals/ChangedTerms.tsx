import type { TermChange } from "./termChanges";

/** What a person changed from a draft: each term, before and after. */
export default function ChangedTerms({ heading, changes }: { heading: string; changes: TermChange[] }) {
  return (
    <div className="space-y-1 text-sm">
      <h3 className="text-xs text-slate-500">{heading}</h3>
      <ul aria-label={heading}>
        {changes.map(({ name, from, to }) => (
          <li key={name}>
            {name}: <s className="text-slate-500">{from || "none"}</s> <span className="font-semibold">{to || "none"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
