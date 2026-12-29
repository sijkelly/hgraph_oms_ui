interface FieldProps {
  label: string;
  value: string;
}

export default function Field({ label, value }: FieldProps) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-slate-900">{value || "\u2014"}</dd>
    </div>
  );
}
