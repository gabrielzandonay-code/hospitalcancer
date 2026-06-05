import { Pencil, Trash2 } from 'lucide-react';
import Badge from './Badge';
import { formatCurrency, formatDateTime, formatNumber, humanize } from '../services/formatters';

function getValue(row, column) {
  if (column.type === 'computedCurrency' && column.key === 'total_vendido') {
    return Number(row.valor_unitario || 0) * Number(row.quantidade_vendida || 0);
  }

  return row[column.key];
}

function renderValue(row, column) {
  const value = getValue(row, column);

  if (column.type === 'currency' || column.type === 'computedCurrency') return formatCurrency(value);
  if (column.type === 'number') return formatNumber(value);
  if (column.type === 'badge') return <Badge value={value} />;
  if (column.type === 'attachmentStatus') return <Badge value={value ? 'com_comprovante' : 'sem_comprovante'} />;
  if (column.type === 'date') return formatDateTime(value);
  return humanize(value);
}

export default function DataTable({ columns, rows, loading, onEdit, onDelete, deleteLabel = 'Excluir' }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full table-fixed divide-y divide-line text-sm">
          <thead className="bg-slate-50">
            <tr>
              {columns.map((column) => (
                <th key={column.key} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {column.label}
                </th>
              ))}
              <th className="w-44 px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Acoes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line bg-white">
            {loading ? (
              <tr>
                <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={columns.length + 1}>
                  Carregando registros...
                </td>
              </tr>
            ) : rows.length ? (
              rows.map((row) => (
                <tr key={row.id} className="transition hover:bg-slate-50/80">
                  {columns.map((column) => (
                    <td key={column.key} className="min-w-0 px-4 py-3 text-slate-700">
                      <div className="truncate" title={String(getValue(row, column) ?? '')}>
                        {renderValue(row, column)}
                      </div>
                    </td>
                  ))}
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                        type="button"
                        title="Editar"
                        onClick={() => onEdit(row)}
                      >
                        <Pencil size={14} />
                        Editar
                      </button>
                      <button
                        className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                        type="button"
                        title={deleteLabel}
                        onClick={() => onDelete(row)}
                      >
                        <Trash2 size={14} />
                        {deleteLabel}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={columns.length + 1}>
                  Nenhum registro encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
