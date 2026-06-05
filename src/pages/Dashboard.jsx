import { useEffect, useState } from 'react';
import {
  Banknote,
  ClipboardList,
  Clock3,
  Download,
  Gift,
  Gavel,
  RefreshCcw,
  Ticket,
  TrendingDown,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Wallet
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import Badge from '../components/Badge';
import { api } from '../services/api';
import { formatCurrency, humanize } from '../services/formatters';

function PendingTable({ title, rows, columns }) {
  return (
    <section className="rounded-lg border border-line bg-white shadow-sm">
      <header className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-sm font-bold text-slate-950">{title}</h2>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{rows.length}</span>
      </header>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-line text-sm">
          <thead className="bg-slate-50">
            <tr>
              {columns.map((column) => (
                <th key={column.key} className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length ? (
              rows.map((row) => (
                <tr key={row.id}>
                  {columns.map((column) => {
                    const value = row[column.key];
                    return (
                      <td key={column.key} className="max-w-52 px-4 py-3 text-slate-700">
                        {column.type === 'currency' ? (
                          formatCurrency(value)
                        ) : column.type === 'badge' ? (
                          <Badge value={value} />
                        ) : (
                          <span className="block truncate" title={String(value ?? '')}>
                            {humanize(value)}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-4 py-6 text-center text-sm text-slate-500" colSpan={columns.length}>
                  Sem pendencias.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const dashboard = await api.dashboard();
      setData(dashboard);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  const resumo = data?.resumo || {};
  const pendencias = data?.pendencias || {};

  const officialCards = [
    { label: 'Receita oficial confirmada', value: resumo.receitaConfirmadaFinanceiro, icon: TrendingUp, tone: 'green' },
    { label: 'Despesa oficial confirmada', value: resumo.despesaConfirmadaFinanceiro, icon: TrendingDown, tone: 'red' },
    { label: 'Lucro liquido oficial', value: resumo.lucroLiquidoFinanceiro, icon: Wallet, tone: 'brand' },
    { label: 'Receitas oficiais pendentes', value: resumo.valoresPendentesReceberFinanceiro, icon: Clock3, tone: 'amber' },
    { label: 'Despesas oficiais pendentes', value: resumo.valoresPendentesPagarFinanceiro, icon: Banknote, tone: 'red' }
  ];

  const operationalCards = [
    { label: 'Ingressos pagos', value: resumo.totalIngressosVendidos, type: 'number', icon: Ticket, tone: 'sky' },
    { label: 'Ingressos operacional', value: resumo.totalArrecadadoIngressosOperacional, icon: Ticket, tone: 'green' },
    { label: 'Pulseiras pagantes', value: resumo.totalPulseirasConsumidores, type: 'number', icon: Ticket, tone: 'sky' },
    { label: 'Pulseiras equipe', value: resumo.totalPulseirasEquipe, type: 'number', icon: Users, tone: 'violet' },
    { label: 'Pulseiras cortesia', value: resumo.totalPulseirasCortesia, type: 'number', icon: Ticket, tone: 'slate' },
    { label: 'Pessoas presentes', value: resumo.pessoasPresentes, type: 'number', icon: Users, tone: 'green' },
    { label: 'Doacoes estimadas', value: resumo.totalEstimadoDoacoes, icon: Gift, tone: 'violet' },
    { label: 'Leilao operacional', value: resumo.totalArrecadadoLeilaoOperacional, icon: Gavel, tone: 'green' },
    { label: 'Bar operacional', value: resumo.totalVendidoFichasBarOperacional, icon: UtensilsCrossed, tone: 'brand' },
    { label: 'Pendencias operacionais a receber', value: resumo.valoresPendentesReceberOperacional, icon: Clock3, tone: 'amber' },
    { label: 'Doacoes recebidas', value: resumo.quantidadeDoacoesRecebidas, type: 'number', icon: Gift, tone: 'green' },
    { label: 'Itens pendentes', value: resumo.quantidadeItensPendentes, type: 'number', icon: ClipboardList, tone: 'amber' },
    { label: 'Voluntarios', value: resumo.quantidadeVoluntarios, type: 'number', icon: Users, tone: 'sky' }
  ];

  return (
    <>
      <PageHeader title="Dashboard">
        <button
          className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          type="button"
          onClick={loadDashboard}
          disabled={loading}
        >
          <RefreshCcw size={16} />
          {loading ? 'Atualizando...' : 'Atualizar'}
        </button>
      </PageHeader>

      {error ? (
        <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="mb-3 flex items-center gap-2">
        <Wallet size={18} className="text-brand" />
        <h2 className="text-lg font-bold text-slate-950">Financeiro oficial</h2>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
        {officialCards.map((card) => (
          <StatCard key={card.label} {...card} value={loading ? 0 : card.value} />
        ))}
      </div>

      <div className="mb-3 mt-6 flex items-center gap-2">
        <ClipboardList size={18} className="text-brand" />
        <h2 className="text-lg font-bold text-slate-950">Controles operacionais</h2>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-5">
        {operationalCards.map((card) => (
          <StatCard key={card.label} {...card} value={loading ? 0 : card.value} />
        ))}
      </div>

      <div className="mt-6 flex items-center gap-2">
        <Download size={18} className="text-brand" />
        <h2 className="text-lg font-bold text-slate-950">Pendencias importantes</h2>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <PendingTable
          title="Ingressos com pagamento pendente"
          rows={pendencias.ingressosPendentes || []}
          columns={[
            { key: 'codigo_compra', label: 'Compra' },
            { key: 'comprador_nome', label: 'Comprador' },
            { key: 'quantidade_ingressos', label: 'Qtd.' },
            { key: 'valor_total', label: 'Valor', type: 'currency' }
          ]}
        />
        <PendingTable
          title="Doacoes prometidas"
          rows={pendencias.doacoesPrometidas || []}
          columns={[
            { key: 'codigo', label: 'Codigo' },
            { key: 'doador', label: 'Doador' },
            { key: 'item', label: 'Item' }
          ]}
        />
        <PendingTable
          title="Leilao nao pago"
          rows={pendencias.leilaoNaoPago || []}
          columns={[
            { key: 'codigo_lote', label: 'Lote' },
            { key: 'item', label: 'Item' },
            { key: 'valor_arrematado', label: 'Valor', type: 'currency' }
          ]}
        />
        <PendingTable
          title="Leilao nao retirado"
          rows={pendencias.leilaoNaoRetirado || []}
          columns={[
            { key: 'codigo_lote', label: 'Lote' },
            { key: 'item', label: 'Item' },
            { key: 'status_pagamento', label: 'Pagamento', type: 'badge' }
          ]}
        />
        <PendingTable
          title="Despesas pendentes"
          rows={pendencias.despesasPendentes || []}
          columns={[
            { key: 'categoria', label: 'Categoria' },
            { key: 'descricao', label: 'Descricao' },
            { key: 'valor', label: 'Valor', type: 'currency' }
          ]}
        />
        <PendingTable
          title="Pendencias e observacoes abertas"
          rows={pendencias.pendenciasAbertas || pendencias.ocorrenciasNaoResolvidas || []}
          columns={[
            { key: 'setor', label: 'Setor' },
            { key: 'descricao', label: 'Descricao' },
            { key: 'responsavel', label: 'Responsavel' },
            { key: 'prioridade', label: 'Prioridade', type: 'badge' }
          ]}
        />
      </div>
    </>
  );
}
