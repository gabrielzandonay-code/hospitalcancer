export default function SelectInput({ field, value, onChange }) {
  const options = field.options || [];

  return (
    <label className="space-y-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{field.label}</span>
      <select
        className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
        value={value ?? ''}
        required={field.required}
        onChange={(event) => onChange(field.name, event.target.value)}
      >
        <option value="">Selecione</option>
        {options.map((option) => {
          const normalized = typeof option === 'string' ? { value: option, label: option } : option;
          return (
            <option key={normalized.value} value={normalized.value}>
              {normalized.label}
            </option>
          );
        })}
      </select>
    </label>
  );
}
