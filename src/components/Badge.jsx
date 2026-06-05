import { humanize } from '../services/formatters';

const styles = {
  pago: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  confirmado: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  recebido: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  usado: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  vendido: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  leiloado: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  resolvido: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  retirado: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  entregue: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  sim: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  receita: 'bg-sky-50 text-sky-700 ring-sky-200',
  pix: 'bg-sky-50 text-sky-700 ring-sky-200',
  dinheiro: 'bg-lime-50 text-lime-700 ring-lime-200',
  cartao: 'bg-violet-50 text-violet-700 ring-violet-200',
  pendente: 'bg-amber-50 text-amber-700 ring-amber-200',
  prometido: 'bg-amber-50 text-amber-700 ring-amber-200',
  aberto: 'bg-amber-50 text-amber-700 ring-amber-200',
  em_andamento: 'bg-sky-50 text-sky-700 ring-sky-200',
  sobrando: 'bg-amber-50 text-amber-700 ring-amber-200',
  sobrou: 'bg-amber-50 text-amber-700 ring-amber-200',
  nao: 'bg-slate-100 text-slate-700 ring-slate-200',
  nao_entregue: 'bg-slate-100 text-slate-700 ring-slate-200',
  nao_retirado: 'bg-slate-100 text-slate-700 ring-slate-200',
  nao_informado: 'bg-slate-100 text-slate-700 ring-slate-200',
  despesa: 'bg-rose-50 text-rose-700 ring-rose-200',
  cancelado: 'bg-rose-50 text-rose-700 ring-rose-200',
  descartado: 'bg-rose-50 text-rose-700 ring-rose-200',
  devolvido: 'bg-slate-100 text-slate-700 ring-slate-200',
  outro: 'bg-slate-100 text-slate-700 ring-slate-200',
  alta: 'bg-rose-50 text-rose-700 ring-rose-200',
  media: 'bg-orange-50 text-orange-700 ring-orange-200',
  baixa: 'bg-teal-50 text-teal-700 ring-teal-200',
  consumidor: 'bg-sky-50 text-sky-700 ring-sky-200',
  voluntario_funcionario: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  pagante: 'bg-sky-50 text-sky-700 ring-sky-200',
  equipe: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  cortesia: 'bg-teal-50 text-teal-700 ring-teal-200',
  com_comprovante: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  sem_comprovante: 'bg-slate-100 text-slate-700 ring-slate-200'
};

export default function Badge({ value }) {
  const key = String(value || '').toLowerCase();
  const color = styles[key] || 'bg-slate-50 text-slate-700 ring-slate-200';

  return (
    <span className={`inline-flex max-w-full items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${color}`}>
      <span className="truncate">{humanize(value)}</span>
    </span>
  );
}
