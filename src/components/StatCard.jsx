import { formatCurrency, formatNumber } from '../services/formatters';

const toneClasses = {
  brand: 'bg-brand/10 text-brand',
  green: 'bg-emerald-50 text-emerald-700',
  red: 'bg-rose-50 text-rose-700',
  amber: 'bg-amber-50 text-amber-700',
  slate: 'bg-slate-100 text-slate-700',
  sky: 'bg-sky-50 text-sky-700',
  violet: 'bg-violet-50 text-violet-700'
};

export default function StatCard({ label, value, type = 'currency', icon: Icon, tone = 'brand' }) {
  const formatted = type === 'number' ? formatNumber(value) : formatCurrency(value);

  return (
    <article className="rounded-lg border border-line bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold text-slate-950">{formatted}</p>
        </div>
        {Icon ? (
          <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-md ${toneClasses[tone] || toneClasses.brand}`}>
            <Icon size={20} />
          </div>
        ) : null}
      </div>
    </article>
  );
}
