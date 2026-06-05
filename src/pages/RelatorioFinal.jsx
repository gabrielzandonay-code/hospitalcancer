import { useEffect, useState } from 'react';
import { Download, FileJson, Gift, Gavel, Paperclip, RefreshCcw, Ticket, TrendingDown, TrendingUp, UtensilsCrossed, Wallet } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import { api } from '../services/api';
import { exportTables, tableLabels } from '../config/modules';
import { formatCurrency, humanize } from '../services/formatters';

function CategoryTable({ title, rows }) {
  return (
    <section className="rounded-lg border border-line bg-white shadow-sm">
      <header className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-bold text-slate-950">{title}</h2>
      </header>
      <table className="min-w-full divide-y divide-line text-sm">
        <thead className="bg-slate-50">
          <tr>
            <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Categoria</th>
            <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.length ? (
            rows.map((row) => (
              <tr key={row.categoria}>
                <td className="px-4 py-3 text-slate-700">{humanize(row.categoria)}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-950">{formatCurrency(row.total)}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td className="px-4 py-6 text-center text-slate-500" colSpan={2}>
                Sem dados.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

export default function RelatorioFinal() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadReport() {
    setLoading(true);
    setError('');
    try {
      const data = await api.report();
      setReport(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function download(path, filename) {
    setError('');
    try {
      await api.download(path, filename);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadReport();
  }, []);

  const resumo = report?.resumo || {};
  const comprovantesFinanceiro = report?.comprovantesFinanceiro || {};
  const cards = [
    { label: 'Receita oficial', value: resumo.receitaConfirmadaFinanceiro, icon: TrendingUp, tone: 'green' },
    { label: 'Despesa oficial', value: resumo.despesaConfirmadaFinanceiro, icon: TrendingDown, tone: 'red' },
    { label: 'Lucro oficial', value: resumo.lucroLiquidoFinanceiro, icon: Wallet, tone: 'brand' },
    { label: 'Doacoes estimadas', value: resumo.totalEstimadoDoacoes, icon: Gift, tone: 'violet' },
    { label: 'Leilao operacional', value: resumo.totalArrecadadoLeilaoOperacional, icon: Gavel, tone: 'green' },
    { label: 'Ingressos operacional', value: resumo.totalArrecadadoIngressosOperacional, icon: Ticket, tone: 'sky' },
    { label: 'Bar operacional', value: resumo.totalVendidoFichasBarOperacional, icon: UtensilsCrossed, tone: 'brand' },
    { label: 'Receitas oficiais pendentes', value: resumo.valoresPendentesReceberFinanceiro, icon: Download, tone: 'amber' },
    { label: 'Despesas oficiais pendentes', value: resumo.valoresPendentesPagarFinanceiro, icon: Download, tone: 'red' }
  ];
  const comprovanteCards = [
    {
      label: 'Lancamentos com comprovante',
      value: comprovantesFinanceiro.lancamentosComComprovante,
      type: 'number',
      icon: Paperclip,
      tone: 'green'
    },
    {
      label: 'Lancamentos sem comprovante',
      value: comprovantesFinanceiro.lancamentosSemComprovante,
      type: 'number',
      icon: Paperclip,
      tone: 'amber'
    },
    {
      label: 'Despesas confirmadas sem comprovante',
      value: comprovantesFinanceiro.despesasConfirmadasSemComprovante,
      type: 'number',
      icon: TrendingDown,
      tone: 'red'
    },
    {
      label: 'Receitas confirmadas sem comprovante',
      value: comprovantesFinanceiro.receitasConfirmadasSemComprovante,
      type: 'number',
      icon: TrendingUp,
      tone: 'amber'
    }
  ];

  return (
    <>
      <PageHeader title="Relatorio Final">
        <button
          className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          type="button"
          onClick={loadReport}
          disabled={loading}
        >
          <RefreshCcw size={16} />
          {loading ? 'Atualizando...' : 'Atualizar'}
        </button>
        <button
          className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          type="button"
          onClick={() => download('/report/export/json', 'relatorio-final.json')}
        >
          <FileJson size={16} />
          JSON
        </button>
        <button
          className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand/90"
          type="button"
          onClick={() => download('/report/export/csv', 'relatorio-final.csv')}
        >
          <Download size={16} />
          CSV
        </button>
      </PageHeader>

      {error ? (
        <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <StatCard key={card.label} {...card} value={loading ? 0 : card.value} />
        ))}
      </div>

      <section className="mt-6">
        <h2 className="mb-3 text-sm font-bold text-slate-950">Comprovantes financeiros</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {comprovanteCards.map((card) => (
            <StatCard key={card.label} {...card} value={loading ? 0 : card.value} />
          ))}
        </div>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <CategoryTable title="Receitas oficiais por categoria" rows={report?.receitasPorCategoria || []} />
        <CategoryTable title="Despesas oficiais por categoria" rows={report?.despesasPorCategoria || []} />
      </div>

      <section className="mt-6 rounded-lg border border-line bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="text-sm font-bold text-slate-950">Exportacao CSV das principais tabelas</h2>
          <div className="flex flex-wrap gap-2">
            {exportTables.map((table) => (
              <button
                key={table}
                className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                type="button"
                onClick={() => download(`/export/${table}`, `${table}.csv`)}
              >
                <Download size={14} />
                {tableLabels[table] || table}
              </button>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
