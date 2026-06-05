export default function FormInput({ field, value, onChange }) {
  const commonClasses =
    'w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20';

  function normalizeCurrency(input) {
    const text = String(input || '').trim();
    if (!text) return '';

    const sanitized = text.replace(/[^\d,.-]/g, '');
    const lastComma = sanitized.lastIndexOf(',');
    const lastDot = sanitized.lastIndexOf('.');
    const decimalSeparator = lastComma > lastDot ? ',' : '.';
    const normalized =
      decimalSeparator === ','
        ? sanitized.replace(/\./g, '').replace(',', '.')
        : sanitized.replace(/,/g, '');
    const number = Number(normalized);
    if (!Number.isFinite(number)) return '';

    return number.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  if (field.type === 'textarea') {
    return (
      <label className="space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{field.label}</span>
        <textarea
          className={`${commonClasses} min-h-24 resize-y`}
          value={value ?? ''}
          required={field.required}
          onChange={(event) => onChange(field.name, event.target.value)}
        />
      </label>
    );
  }

  if (field.type === 'currency') {
    return (
      <label className="space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{field.label}</span>
        <div className="flex rounded-md border border-line bg-white transition focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
          <span className="grid w-12 place-items-center border-r border-line text-sm font-semibold text-slate-500">R$</span>
          <input
            className="w-full rounded-r-md bg-transparent px-3 py-2 text-sm text-slate-900 outline-none"
            type="text"
            inputMode="decimal"
            value={value ?? ''}
            required={field.required}
            placeholder="0,00"
            onBlur={(event) => onChange(field.name, normalizeCurrency(event.target.value))}
            onChange={(event) => onChange(field.name, event.target.value)}
          />
        </div>
      </label>
    );
  }

  return (
    <label className="space-y-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{field.label}</span>
      <input
        className={commonClasses}
        type={field.type || 'text'}
        step={field.step}
        value={value ?? ''}
        required={field.required}
        onChange={(event) => onChange(field.name, event.target.value)}
      />
    </label>
  );
}
