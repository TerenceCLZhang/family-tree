interface StatProps {
  label: string;
  value: string;
}

export default function Stat({ label, value }: StatProps) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs font-medium tracking-wide text-gray-400 uppercase">{label}</span>
      <span className="text-sm text-gray-800">{value}</span>
    </div>
  );
}
