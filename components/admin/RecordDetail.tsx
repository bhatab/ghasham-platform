/** A reusable labelled value for admin definition lists. */
export function RecordDetail({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-bold text-muted-foreground">{label}</dt>
      <dd
        dir={mono ? "ltr" : undefined}
        className={`mt-1 font-bold text-foreground ${mono ? "break-all font-mono text-xs" : "break-words leading-6"}`}
      >
        {value}
      </dd>
    </div>
  );
}
