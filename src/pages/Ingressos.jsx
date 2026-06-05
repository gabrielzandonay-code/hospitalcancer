import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  DoorOpen,
  ExternalLink,
  FileSearch,
  Paperclip,
  Plus,
  RefreshCcw,
  Save,
  Search,
  Ticket,
  Trash2,
  Users,
  X
} from 'lucide-react';
import Badge from '../components/Badge';
import ConfirmDialog from '../components/ConfirmDialog';
import Modal from '../components/Modal';
import PageHeader from '../components/PageHeader';
import { api } from '../services/api';
import { formatCurrency, formatNumber, humanize } from '../services/formatters';

const paymentOptions = [
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'pix', label: 'Pix' },
  { value: 'cartao', label: 'Cartao' },
  { value: 'outro', label: 'Outro' },
  { value: 'nao_informado', label: 'Nao informado' }
];

const paymentStatusOptions = [
  { value: 'pago', label: 'Pago' },
  { value: 'pendente', label: 'Pendente' },
  { value: 'cancelado', label: 'Cancelado' }
];

const pulseiraTypeOptions = [
  { value: 'pagante', label: 'Pagante' },
  { value: 'equipe', label: 'Equipe' },
  { value: 'cortesia', label: 'Cortesia' }
];

const yesNoOptions = [
  { value: 'sim', label: 'Sim' },
  { value: 'nao', label: 'Nao' }
];

const allowedComprovanteExtensions = ['.jpg', '.jpeg', '.png', '.pdf'];

const emptyCompra = {
  codigo_compra: '',
  comprador_nome: '',
  comprador_telefone: '',
  responsavel_venda: '',
  quantidade_ingressos: 1,
  valor_unitario: '0,00',
  valor_total: '0,00',
  forma_pagamento: 'nao_informado',
  status_pagamento: 'pendente',
  data_pagamento: '',
  id_transacao: '',
  observacao: ''
};

const emptyPulseira = {
  compra_id: '',
  numero_pulseira: '',
  nome_participante: '',
  telefone_participante: '',
  tipo_pulseira: 'equipe',
  status_pulseira: 'nao_entregue',
  entrou_evento: 'nao',
  observacao: ''
};

function parseDecimal(value) {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const sanitized = String(value).replace(/[^\d,.-]/g, '');
  const lastComma = sanitized.lastIndexOf(',');
  const lastDot = sanitized.lastIndexOf('.');
  const normalized =
    lastComma > lastDot ? sanitized.replace(/\./g, '').replace(',', '.') : sanitized.replace(/,/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toCurrencyInput(value) {
  return Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function getFileName(path) {
  if (!path) return '';
  return String(path).split(/[\\/]/).pop();
}

function isValidComprovanteFile(file) {
  const name = file?.name || '';
  return allowedComprovanteExtensions.some((ext) => name.toLowerCase().endsWith(ext));
}

function isEmptyCompraField(field, value) {
  if (value === undefined || value === null || value === '') return true;
  if (field === 'valor_unitario') return parseDecimal(value) === 0;
  if (field === 'valor_total') return parseDecimal(value) === 0;
  if (field === 'forma_pagamento') return value === 'nao_informado';
  if (field === 'status_pagamento') return value === 'pendente';
  return false;
}

function compraToDraft(compra) {
  return {
    codigo_compra: compra.codigo_compra || '',
    comprador_nome: compra.comprador_nome || '',
    comprador_telefone: compra.comprador_telefone || '',
    responsavel_venda: compra.responsavel_venda || '',
    quantidade_ingressos: compra.quantidade_ingressos || 1,
    valor_unitario: toCurrencyInput(compra.valor_unitario),
    valor_total: toCurrencyInput(compra.valor_total),
    forma_pagamento: compra.forma_pagamento || 'nao_informado',
    status_pagamento: compra.status_pagamento || 'pendente',
    data_pagamento: compra.data_pagamento || '',
    id_transacao: compra.id_transacao || '',
    observacao: compra.observacao || ''
  };
}

function pulseiraToDraft(pulseira) {
  return {
    compra_id: pulseira.compra_id || '',
    numero_pulseira: pulseira.numero_pulseira || '',
    nome_participante: pulseira.nome_participante || '',
    telefone_participante: pulseira.telefone_participante || '',
    tipo_pulseira: pulseira.tipo_pulseira || 'pagante',
    status_pulseira: pulseira.status_pulseira || 'nao_entregue',
    entrou_evento: pulseira.entrou_evento || 'nao',
    observacao: pulseira.observacao || ''
  };
}

function Field({ label, children, span = false }) {
  return (
    <label className={`space-y-1.5 ${span ? 'md:col-span-2' : ''}`}>
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function inputClass() {
  return 'w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20';
}

export default function Ingressos() {
  const compraFileInputRef = useRef(null);
  const [activeTab, setActiveTab] = useState('compras');
  const [compras, setCompras] = useState([]);
  const [pulseiras, setPulseiras] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [searchCompras, setSearchCompras] = useState('');
  const [searchPulseiras, setSearchPulseiras] = useState('');
  const [pulseiraCompraFilter, setPulseiraCompraFilter] = useState('');
  const [compraModalOpen, setCompraModalOpen] = useState(false);
  const [pulseiraModalOpen, setPulseiraModalOpen] = useState(false);
  const [editingCompra, setEditingCompra] = useState(null);
  const [editingPulseira, setEditingPulseira] = useState(null);
  const [compraDraft, setCompraDraft] = useState(emptyCompra);
  const [pulseiraDraft, setPulseiraDraft] = useState(emptyPulseira);
  const [compraFile, setCompraFile] = useState(null);
  const [compraFileDragging, setCompraFileDragging] = useState(false);
  const [compraAnalysisLoading, setCompraAnalysisLoading] = useState(false);
  const [compraAnalysisResult, setCompraAnalysisResult] = useState(null);
  const [compraAnalysisError, setCompraAnalysisError] = useState('');
  const [valorTotalManual, setValorTotalManual] = useState(false);
  const [syncAfterSave, setSyncAfterSave] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [analysis, setAnalysis] = useState(null);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const [comprasData, pulseirasData] = await Promise.all([api.list('/compras-ingressos'), api.list('/pulseiras')]);
      setCompras(comprasData);
      setPulseiras(pulseirasData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const filteredCompras = useMemo(() => {
    const search = searchCompras.trim().toLowerCase();
    return compras.filter((compra) => {
      const text = [
        compra.codigo_compra,
        compra.comprador_nome,
        compra.comprador_telefone,
        compra.responsavel_venda,
        compra.status_pagamento,
        compra.forma_pagamento
      ]
        .join(' ')
        .toLowerCase();
      return !search || text.includes(search);
    });
  }, [compras, searchCompras]);

  const filteredPulseiras = useMemo(() => {
    const search = searchPulseiras.trim().toLowerCase();
    return pulseiras.filter((pulseira) => {
      if (pulseiraCompraFilter && String(pulseira.compra_id || '') !== String(pulseiraCompraFilter)) return false;
      const text = [
        pulseira.numero_pulseira,
        pulseira.nome_participante,
        pulseira.telefone_participante,
        pulseira.comprador_nome,
        pulseira.tipo_pulseira,
        pulseira.status_pulseira,
        pulseira.entrou_evento,
        pulseira.observacao
      ]
        .join(' ')
        .toLowerCase();
      return !search || text.includes(search);
    });
  }, [pulseiras, pulseiraCompraFilter, searchPulseiras]);

  function openNewCompra() {
    setEditingCompra(null);
    setCompraDraft(emptyCompra);
    setCompraFile(null);
    setCompraFileDragging(false);
    setCompraAnalysisLoading(false);
    setCompraAnalysisResult(null);
    setCompraAnalysisError('');
    setValorTotalManual(false);
    setSyncAfterSave(false);
    setCompraModalOpen(true);
  }

  function openEditCompra(compra) {
    setEditingCompra(compra);
    setCompraDraft(compraToDraft(compra));
    setCompraFile(null);
    setCompraFileDragging(false);
    setCompraAnalysisLoading(false);
    setCompraAnalysisResult(null);
    setCompraAnalysisError('');
    setValorTotalManual(true);
    setSyncAfterSave(false);
    setCompraModalOpen(true);
  }

  function openNewPulseira(tipo = 'equipe') {
    setEditingPulseira(null);
    setPulseiraDraft({ ...emptyPulseira, tipo_pulseira: tipo });
    setPulseiraModalOpen(true);
  }

  function openEditPulseira(pulseira) {
    setEditingPulseira(pulseira);
    setPulseiraDraft(pulseiraToDraft(pulseira));
    setPulseiraModalOpen(true);
  }

  function updateCompraDraft(name, value) {
    setCompraDraft((current) => {
      const next = { ...current, [name]: value };
      if (name === 'valor_total') {
        setValorTotalManual(true);
      }
      if ((name === 'quantidade_ingressos' || name === 'valor_unitario') && !valorTotalManual) {
        next.valor_total = toCurrencyInput(parseDecimal(next.quantidade_ingressos) * parseDecimal(next.valor_unitario));
      }
      return next;
    });
  }

  async function processCompraComprovanteFile(file, resetInput = false) {
    setCompraAnalysisResult(null);
    setCompraAnalysisError('');

    if (!file) {
      setCompraFile(null);
      return;
    }

    if (!isValidComprovanteFile(file)) {
      setCompraFile(null);
      setCompraAnalysisError('Arquivo invalido. Use JPG, JPEG, PNG ou PDF.');
      if (resetInput && compraFileInputRef.current) {
        compraFileInputRef.current.value = '';
      }
      return;
    }

    setCompraFile(file);
    setCompraAnalysisLoading(true);
    try {
      const result = await api.analisarComprovanteArquivo(file, {
        modulo: 'compras-ingressos',
        valor_unitario: parseDecimal(compraDraft.valor_unitario)
      });
      setCompraAnalysisResult(result);
    } catch (err) {
      setCompraAnalysisError(`${err.message} O arquivo continua anexado para salvamento manual.`);
    } finally {
      setCompraAnalysisLoading(false);
    }
  }

  function handleCompraFileChange(event) {
    const file = event.target.files?.[0] || null;
    processCompraComprovanteFile(file, true);
  }

  function getDroppedCompraFile(event) {
    const items = Array.from(event.dataTransfer?.items || []);
    const itemFile = items.find((item) => item.kind === 'file')?.getAsFile();
    return itemFile || event.dataTransfer?.files?.[0] || null;
  }

  function handleCompraFileDragOver(event) {
    event.preventDefault();
    event.stopPropagation();
    setCompraFileDragging(true);
  }

  function handleCompraFileDragLeave(event) {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setCompraFileDragging(false);
  }

  function handleCompraFileDrop(event) {
    event.preventDefault();
    event.stopPropagation();
    setCompraFileDragging(false);
    processCompraComprovanteFile(getDroppedCompraFile(event));
  }

  function applyCompraSuggestions(result = compraAnalysisResult) {
    if (!result) return;

    const suggestions = [
      { field: 'comprador_nome', value: result.pagador_sugerido },
      {
        field: 'valor_unitario',
        value: result.quantidade_ingressos_sugerida
          ? toCurrencyInput(result.valor_unitario_sugerido || 70)
          : null
      },
      { field: 'valor_total', value: result.valor_sugerido ? toCurrencyInput(result.valor_sugerido) : null },
      { field: 'forma_pagamento', value: result.forma_pagamento_sugerida },
      { field: 'data_pagamento', value: result.data_sugerida },
      { field: 'id_transacao', value: result.id_transacao_sugerido },
      { field: 'status_pagamento', value: result.status_pagamento_sugerido }
    ].filter((suggestion) => suggestion.value !== undefined && suggestion.value !== null && suggestion.value !== '');

    const quantitySuggestion = result.quantidade_ingressos_sugerida;
    const overwrites = suggestions.filter(({ field, value }) => {
      const current = compraDraft[field];
      return !isEmptyCompraField(field, current) && String(current) !== String(value);
    });

    if (overwrites.length) {
      const confirmed = window.confirm('Alguns campos ja estao preenchidos. Deseja substituir pelos dados sugeridos?');
      if (!confirmed) return;
    }

    let shouldApplyQuantity = false;
    if (quantitySuggestion && Number(quantitySuggestion) !== Number(compraDraft.quantidade_ingressos || 1)) {
      shouldApplyQuantity = window.confirm('Aplicar a quantidade sugerida? Se a compra ja existir, as pulseiras deverao ser ajustadas apos salvar.');
    }

    setCompraDraft((current) => {
      const next = { ...current };
      suggestions.forEach(({ field, value }) => {
        if (isEmptyCompraField(field, next[field]) || overwrites.some((item) => item.field === field)) {
          next[field] = value;
        }
      });

      if (shouldApplyQuantity) {
        next.quantidade_ingressos = quantitySuggestion;
      }

      return next;
    });

    if (suggestions.some(({ field }) => field === 'valor_total')) {
      setValorTotalManual(true);
    }
    if (shouldApplyQuantity && editingCompra) {
      setSyncAfterSave(true);
    }
    setCompraAnalysisResult(null);
  }

  function updatePulseiraDraft(name, value) {
    setPulseiraDraft((current) => ({ ...current, [name]: value }));
  }

  function buildCompraPayload() {
    return {
      ...compraDraft,
      quantidade_ingressos: Number(compraDraft.quantidade_ingressos || 1),
      valor_unitario: compraDraft.valor_unitario,
      valor_total: compraDraft.valor_total
    };
  }

  async function saveCompra(event) {
    event.preventDefault();
    setSaving(true);
    setError('');

    try {
      const quantityChanged =
        editingCompra && Number(editingCompra.quantidade_ingressos || 1) !== Number(compraDraft.quantidade_ingressos || 1);
      let shouldSync = syncAfterSave;
      if (quantityChanged && !shouldSync) {
        shouldSync = window.confirm('A quantidade de ingressos mudou. Deseja ajustar as pulseiras geradas apos salvar?');
      }

      const payload = buildCompraPayload();
      let saved = editingCompra
        ? await api.update('/compras-ingressos', editingCompra.id, payload)
        : await api.create('/compras-ingressos', payload);

      if (compraFile) {
        saved = await api.uploadComprovante('/compras-ingressos', saved.id, compraFile);
      }

      if (shouldSync) {
        await api.gerarPulseirasCompra(saved.id);
      }

      setCompraModalOpen(false);
      setEditingCompra(null);
      setCompraFile(null);
      setCompraAnalysisResult(null);
      setCompraAnalysisError('');
      setSyncAfterSave(false);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function savePulseira(event) {
    event.preventDefault();
    setSaving(true);
    setError('');

    try {
      if (editingPulseira) {
        await api.update('/pulseiras', editingPulseira.id, pulseiraDraft);
      } else {
        await api.create('/pulseiras', pulseiraDraft);
      }

      setPulseiraModalOpen(false);
      setEditingPulseira(null);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function runConfirmAction() {
    if (!confirmTarget) return;
    setSaving(true);
    setError('');

    try {
      if (confirmTarget.type === 'cancelCompra') {
        await api.remove('/compras-ingressos', confirmTarget.record.id);
      }
      if (confirmTarget.type === 'cancelPulseira') {
        await api.remove('/pulseiras', confirmTarget.record.id);
      }
      if (confirmTarget.type === 'removeComprovante') {
        await api.removeComprovante('/compras-ingressos', confirmTarget.record.id);
      }
      setConfirmTarget(null);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function viewComprovante(compra) {
    window.open(api.comprovanteUrl('/compras-ingressos', compra.id), '_blank', 'noopener,noreferrer');
  }

  async function analyzeComprovante(compra) {
    setSaving(true);
    setError('');
    try {
      const result = await api.analisarComprovante({
        modulo: 'compras-ingressos',
        id: compra.id,
        valor_unitario: compra.valor_unitario
      });
      setAnalysis({ compra, result });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function applyAnalysis() {
    if (!analysis) return;
    const { compra, result } = analysis;
    const nextDraft = compraToDraft(compra);
    const changes = [];
    const overwrites = [];

    function applyField(field, value) {
      if (value === null || value === undefined || value === '') return;
      const current = nextDraft[field];
      const normalizedValue = field.includes('valor') ? toCurrencyInput(value) : value;
      if (current && String(current) !== String(normalizedValue)) overwrites.push(field);
      nextDraft[field] = normalizedValue;
      changes.push(field);
    }

    applyField('valor_total', result.valor_sugerido);
    applyField('data_pagamento', result.data_sugerida);
    applyField('forma_pagamento', result.forma_pagamento_sugerida);
    applyField('comprador_nome', result.pagador_sugerido);
    applyField('id_transacao', result.id_transacao_sugerido);
    applyField('quantidade_ingressos', result.quantidade_ingressos_sugerida);

    if (!changes.length) {
      setAnalysis(null);
      return;
    }

    if (overwrites.length) {
      const confirmed = window.confirm('Alguns campos ja estao preenchidos. Deseja substituir pelos dados sugeridos?');
      if (!confirmed) return;
    }

    if (
      result.quantidade_ingressos_sugerida &&
      Number(result.quantidade_ingressos_sugerida) !== Number(compra.quantidade_ingressos || 1)
    ) {
      const confirmed = window.confirm('Aplicar a quantidade sugerida e ajustar as pulseiras depois de salvar?');
      if (!confirmed) return;
      setSyncAfterSave(true);
    }

    setEditingCompra(compra);
    setCompraDraft(nextDraft);
    setCompraFile(null);
    setValorTotalManual(true);
    setCompraModalOpen(true);
    setAnalysis(null);
  }

  async function quickUpdatePulseira(pulseira, patch) {
    setSaving(true);
    setError('');
    try {
      await api.update('/pulseiras', pulseira.id, { ...pulseiraToDraft(pulseira), ...patch });
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function openPulseirasCompra(compra) {
    setPulseiraCompraFilter(String(compra.id));
    setActiveTab('pulseiras');
  }

  return (
    <>
      <PageHeader title="Ingressos/Pulseiras">
        <button
          className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          type="button"
          onClick={loadData}
          disabled={loading}
        >
          <RefreshCcw size={16} />
          {loading ? 'Atualizando...' : 'Atualizar'}
        </button>
        {activeTab === 'compras' ? (
          <button
            className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand/90"
            type="button"
            onClick={openNewCompra}
          >
            <Plus size={16} />
            Nova compra
          </button>
        ) : (
          <>
            <button
              className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              type="button"
              onClick={() => openNewPulseira('equipe')}
            >
              <Users size={16} />
              Pulseira equipe
            </button>
            <button
              className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand/90"
              type="button"
              onClick={() => openNewPulseira('cortesia')}
            >
              <Ticket size={16} />
              Cortesia
            </button>
          </>
        )}
      </PageHeader>

      {error ? (
        <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap gap-2">
        <button
          className={`rounded-md px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'compras' ? 'bg-brand text-white' : 'border border-line bg-white text-slate-700 hover:bg-slate-50'
          }`}
          type="button"
          onClick={() => setActiveTab('compras')}
        >
          Compras de Ingressos
        </button>
        <button
          className={`rounded-md px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'pulseiras' ? 'bg-brand text-white' : 'border border-line bg-white text-slate-700 hover:bg-slate-50'
          }`}
          type="button"
          onClick={() => setActiveTab('pulseiras')}
        >
          Pulseiras/Participantes
        </button>
      </div>

      {activeTab === 'compras' ? (
        <section>
          <label className="relative mb-4 block">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
            <input
              className="w-full rounded-md border border-line bg-white py-2 pl-9 pr-3 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
              placeholder="Buscar compra"
              value={searchCompras}
              onChange={(event) => setSearchCompras(event.target.value)}
            />
          </label>

          <div className="overflow-hidden rounded-lg border border-line bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-line text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    {[
                      'Codigo',
                      'Comprador',
                      'Telefone',
                      'Responsavel',
                      'Qtd.',
                      'Valor total',
                      'Pagamento',
                      'Forma',
                      'Comprovante',
                      'Pulseiras',
                      'Nomeados',
                      'Entraram',
                      'Acoes'
                    ].map((label) => (
                      <th key={label} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {loading ? (
                    <tr>
                      <td className="px-4 py-10 text-center text-slate-500" colSpan={13}>
                        Carregando compras...
                      </td>
                    </tr>
                  ) : filteredCompras.length ? (
                    filteredCompras.map((compra) => (
                      <tr key={compra.id} className={compra.cancelado ? 'bg-rose-50/40' : ''}>
                        <td className="px-4 py-3 font-semibold text-slate-800">{humanize(compra.codigo_compra)}</td>
                        <td className="px-4 py-3 text-slate-700">{humanize(compra.comprador_nome)}</td>
                        <td className="px-4 py-3 text-slate-700">{humanize(compra.comprador_telefone)}</td>
                        <td className="px-4 py-3 text-slate-700">{humanize(compra.responsavel_venda)}</td>
                        <td className="px-4 py-3 text-slate-700">{formatNumber(compra.quantidade_ingressos)}</td>
                        <td className="px-4 py-3 font-semibold text-slate-950">{formatCurrency(compra.valor_total)}</td>
                        <td className="px-4 py-3"><Badge value={compra.cancelado ? 'cancelado' : compra.status_pagamento} /></td>
                        <td className="px-4 py-3"><Badge value={compra.forma_pagamento} /></td>
                        <td className="px-4 py-3"><Badge value={compra.comprovante_path ? 'com_comprovante' : 'sem_comprovante'} /></td>
                        <td className="px-4 py-3 text-slate-700">{formatNumber(compra.pulseiras_geradas)}</td>
                        <td className="px-4 py-3 text-slate-700">{formatNumber(compra.participantes_nomeados)}</td>
                        <td className="px-4 py-3 text-slate-700">{formatNumber(compra.pessoas_entraram)}</td>
                        <td className="px-4 py-3">
                          <div className="flex min-w-96 flex-wrap gap-2">
                            <button className="rounded-md border border-line px-2.5 py-1.5 text-xs font-semibold" type="button" onClick={() => openEditCompra(compra)}>
                              Editar
                            </button>
                            <button className="rounded-md border border-line px-2.5 py-1.5 text-xs font-semibold" type="button" onClick={() => openPulseirasCompra(compra)}>
                              Pulseiras
                            </button>
                            {compra.comprovante_path ? (
                              <>
                                <button className="rounded-md border border-line px-2.5 py-1.5 text-xs font-semibold" type="button" onClick={() => viewComprovante(compra)}>
                                  Ver
                                </button>
                                <button className="rounded-md border border-line px-2.5 py-1.5 text-xs font-semibold" type="button" onClick={() => analyzeComprovante(compra)} disabled={saving}>
                                  Ler
                                </button>
                                <button
                                  className="rounded-md border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700"
                                  type="button"
                                  onClick={() => setConfirmTarget({ type: 'removeComprovante', record: compra })}
                                >
                                  Remover comp.
                                </button>
                              </>
                            ) : null}
                            {!compra.cancelado ? (
                              <button
                                className="rounded-md border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700"
                                type="button"
                                onClick={() => setConfirmTarget({ type: 'cancelCompra', record: compra })}
                              >
                                Cancelar
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="px-4 py-10 text-center text-slate-500" colSpan={13}>
                        Nenhuma compra encontrada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : (
        <section>
          <div className="mb-4 flex flex-col gap-3 lg:flex-row">
            <label className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
              <input
                className="w-full rounded-md border border-line bg-white py-2 pl-9 pr-3 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
                placeholder="Buscar pulseira ou participante"
                value={searchPulseiras}
                onChange={(event) => setSearchPulseiras(event.target.value)}
              />
            </label>
            <select className={`${inputClass()} lg:w-72`} value={pulseiraCompraFilter} onChange={(event) => setPulseiraCompraFilter(event.target.value)}>
              <option value="">Todas as compras</option>
              {compras.map((compra) => (
                <option key={compra.id} value={compra.id}>
                  {compra.codigo_compra || `Compra ${compra.id}`} - {compra.comprador_nome}
                </option>
              ))}
            </select>
            {pulseiraCompraFilter ? (
              <button className="rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-slate-700" type="button" onClick={() => setPulseiraCompraFilter('')}>
                Limpar filtro
              </button>
            ) : null}
          </div>

          <div className="overflow-hidden rounded-lg border border-line bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-line text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    {['Pulseira', 'Participante', 'Telefone', 'Comprador', 'Tipo', 'Status', 'Entrou', 'Observacao', 'Acoes'].map((label) => (
                      <th key={label} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {loading ? (
                    <tr>
                      <td className="px-4 py-10 text-center text-slate-500" colSpan={9}>
                        Carregando pulseiras...
                      </td>
                    </tr>
                  ) : filteredPulseiras.length ? (
                    filteredPulseiras.map((pulseira) => (
                      <tr key={pulseira.id} className={pulseira.cancelado ? 'bg-rose-50/40' : ''}>
                        <td className="px-4 py-3 font-semibold text-slate-800">{humanize(pulseira.numero_pulseira)}</td>
                        <td className="px-4 py-3 text-slate-700">{humanize(pulseira.nome_participante)}</td>
                        <td className="px-4 py-3 text-slate-700">{humanize(pulseira.telefone_participante)}</td>
                        <td className="px-4 py-3 text-slate-700">{humanize(pulseira.comprador_nome)}</td>
                        <td className="px-4 py-3"><Badge value={pulseira.tipo_pulseira} /></td>
                        <td className="px-4 py-3"><Badge value={pulseira.cancelado ? 'cancelado' : pulseira.status_pulseira} /></td>
                        <td className="px-4 py-3"><Badge value={pulseira.entrou_evento} /></td>
                        <td className="max-w-64 px-4 py-3 text-slate-700">
                          <span className="block truncate" title={pulseira.observacao || ''}>{humanize(pulseira.observacao)}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex min-w-72 flex-wrap gap-2">
                            <button className="rounded-md border border-line px-2.5 py-1.5 text-xs font-semibold" type="button" onClick={() => openEditPulseira(pulseira)}>
                              Editar
                            </button>
                            {!pulseira.cancelado && pulseira.status_pulseira !== 'entregue' ? (
                              <button className="rounded-md border border-line px-2.5 py-1.5 text-xs font-semibold" type="button" onClick={() => quickUpdatePulseira(pulseira, { status_pulseira: 'entregue' })}>
                                Entregar
                              </button>
                            ) : null}
                            {!pulseira.cancelado && pulseira.entrou_evento !== 'sim' ? (
                              <button className="rounded-md border border-line px-2.5 py-1.5 text-xs font-semibold" type="button" onClick={() => quickUpdatePulseira(pulseira, { entrou_evento: 'sim' })}>
                                Entrada
                              </button>
                            ) : null}
                            {!pulseira.cancelado ? (
                              <button className="rounded-md border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700" type="button" onClick={() => setConfirmTarget({ type: 'cancelPulseira', record: pulseira })}>
                                Cancelar
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="px-4 py-10 text-center text-slate-500" colSpan={9}>
                        Nenhuma pulseira encontrada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <Modal open={compraModalOpen} title={editingCompra ? 'Editar compra de ingressos' : 'Nova compra de ingressos'} onClose={() => setCompraModalOpen(false)}>
        <form className="space-y-5" onSubmit={saveCompra}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Codigo da compra">
              <input className={inputClass()} value={compraDraft.codigo_compra} onChange={(event) => updateCompraDraft('codigo_compra', event.target.value)} placeholder="Gerado automaticamente" />
            </Field>
            <Field label="Comprador">
              <input className={inputClass()} value={compraDraft.comprador_nome} required onChange={(event) => updateCompraDraft('comprador_nome', event.target.value)} />
            </Field>
            <Field label="Telefone do comprador">
              <input className={inputClass()} value={compraDraft.comprador_telefone} onChange={(event) => updateCompraDraft('comprador_telefone', event.target.value)} />
            </Field>
            <Field label="Responsavel pela venda">
              <input className={inputClass()} value={compraDraft.responsavel_venda} onChange={(event) => updateCompraDraft('responsavel_venda', event.target.value)} />
            </Field>
            <Field label="Quantidade de ingressos">
              <input className={inputClass()} type="number" min="1" step="1" value={compraDraft.quantidade_ingressos} required onChange={(event) => updateCompraDraft('quantidade_ingressos', event.target.value)} />
            </Field>
            <Field label="Valor unitario">
              <input className={inputClass()} inputMode="decimal" value={compraDraft.valor_unitario} onBlur={() => updateCompraDraft('valor_unitario', toCurrencyInput(parseDecimal(compraDraft.valor_unitario)))} onChange={(event) => updateCompraDraft('valor_unitario', event.target.value)} />
            </Field>
            <Field label="Valor total">
              <input className={inputClass()} inputMode="decimal" value={compraDraft.valor_total} onBlur={() => updateCompraDraft('valor_total', toCurrencyInput(parseDecimal(compraDraft.valor_total)))} onChange={(event) => updateCompraDraft('valor_total', event.target.value)} />
            </Field>
            <Field label="Forma de pagamento">
              <select className={inputClass()} value={compraDraft.forma_pagamento} onChange={(event) => updateCompraDraft('forma_pagamento', event.target.value)}>
                {paymentOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Status do pagamento">
              <select className={inputClass()} value={compraDraft.status_pagamento} onChange={(event) => updateCompraDraft('status_pagamento', event.target.value)}>
                {paymentStatusOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Data do pagamento">
              <input className={inputClass()} type="date" value={compraDraft.data_pagamento} onChange={(event) => updateCompraDraft('data_pagamento', event.target.value)} />
            </Field>
            <Field label="ID da transacao">
              <input className={inputClass()} value={compraDraft.id_transacao} onChange={(event) => updateCompraDraft('id_transacao', event.target.value)} />
            </Field>
            <div className="md:col-span-2">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Comprovante</span>
                <div
                  className={`flex flex-col gap-2 rounded-md border p-3 transition sm:flex-row sm:items-center ${
                    compraFileDragging
                      ? 'border-brand bg-brand/5 ring-2 ring-brand/20'
                      : 'border-line bg-white'
                  }`}
                  onDragOver={handleCompraFileDragOver}
                  onDragLeave={handleCompraFileDragLeave}
                  onDrop={handleCompraFileDrop}
                >
                  <input
                    ref={compraFileInputRef}
                    id="compra-comprovante"
                    className="hidden"
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    onChange={handleCompraFileChange}
                  />
                  <button
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-line bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                    type="button"
                    onClick={() => compraFileInputRef.current?.click()}
                  >
                    <Paperclip size={16} />
                    Anexar comprovante
                  </button>
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-600">
                    {compraFileDragging
                      ? 'Solte o comprovante aqui'
                      : compraFile?.name || getFileName(editingCompra?.comprovante_path) || 'Nenhum arquivo anexado'}
                  </span>
                </div>
                {compraAnalysisLoading ? (
                  <div className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-700">
                    Analisando comprovante...
                  </div>
                ) : null}
                {compraAnalysisError ? (
                  <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700">
                    {compraAnalysisError}
                  </div>
                ) : null}
                {compraAnalysisResult ? (
                  <div className="rounded-md border border-line bg-slate-50 p-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-bold text-slate-950">Sugestoes do comprovante</p>
                        <p className="mt-1 text-xs font-semibold text-amber-700">
                          Leitura automatica pode conter erros. Confira antes de salvar.
                        </p>
                      </div>
                      <button
                        className="inline-flex items-center justify-center gap-2 rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white"
                        type="button"
                        onClick={() => applyCompraSuggestions(compraAnalysisResult)}
                      >
                        <CheckCircle2 size={15} />
                        Aplicar sugestoes
                      </button>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
                      {[
                        ['Comprador', humanize(compraAnalysisResult.pagador_sugerido)],
                        ['Valor total', compraAnalysisResult.valor_sugerido ? formatCurrency(compraAnalysisResult.valor_sugerido) : '-'],
                        ['Forma', humanize(compraAnalysisResult.forma_pagamento_sugerida)],
                        ['Status', humanize(compraAnalysisResult.status_pagamento_sugerido)],
                        ['Data', humanize(compraAnalysisResult.data_sugerida)],
                        ['ID', humanize(compraAnalysisResult.id_transacao_sugerido)],
                        ['Qtd.', humanize(compraAnalysisResult.quantidade_ingressos_sugerida)]
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-md border border-line bg-white px-3 py-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                          <p className="mt-1 truncate text-sm font-semibold text-slate-900" title={String(value)}>
                            {value}
                          </p>
                        </div>
                      ))}
                    </div>
                    {compraAnalysisResult.avisos?.length ? (
                      <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                        {compraAnalysisResult.avisos.map((aviso) => (
                          <p key={aviso}>{aviso}</p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {editingCompra?.comprovante_path ? (
                  <div className="flex flex-wrap gap-2">
                    <button className="inline-flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm font-semibold" type="button" onClick={() => viewComprovante(editingCompra)}>
                      <ExternalLink size={15} />
                      Ver comprovante
                    </button>
                    <button className="inline-flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm font-semibold" type="button" onClick={() => analyzeComprovante(editingCompra)}>
                      <FileSearch size={15} />
                      Ler comprovante
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
            {compraDraft.status_pagamento === 'pago' && compraDraft.forma_pagamento === 'nao_informado' ? (
              <div className="md:col-span-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                Pagamento marcado como pago com forma de pagamento nao informada.
              </div>
            ) : null}
            <Field label="Observacao" span>
              <textarea className={`${inputClass()} min-h-24 resize-y`} value={compraDraft.observacao} onChange={(event) => updateCompraDraft('observacao', event.target.value)} />
            </Field>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button className="inline-flex items-center gap-2 rounded-md border border-line px-4 py-2 text-sm font-semibold text-slate-700" type="button" onClick={() => setCompraModalOpen(false)} disabled={saving}>
              <X size={16} />
              Cancelar
            </button>
            <button className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-70" type="submit" disabled={saving}>
              <Save size={16} />
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={pulseiraModalOpen} title={editingPulseira ? 'Editar pulseira' : 'Nova pulseira'} onClose={() => setPulseiraModalOpen(false)}>
        <form className="space-y-5" onSubmit={savePulseira}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Tipo de pulseira">
              <select className={inputClass()} value={pulseiraDraft.tipo_pulseira} onChange={(event) => updatePulseiraDraft('tipo_pulseira', event.target.value)}>
                {pulseiraTypeOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Compra vinculada">
              <select className={inputClass()} value={pulseiraDraft.compra_id} onChange={(event) => updatePulseiraDraft('compra_id', event.target.value)}>
                <option value="">Sem compra</option>
                {compras.filter((compra) => !compra.cancelado).map((compra) => (
                  <option key={compra.id} value={compra.id}>
                    {compra.codigo_compra || `Compra ${compra.id}`} - {compra.comprador_nome}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Numero da pulseira">
              <input className={inputClass()} value={pulseiraDraft.numero_pulseira} onChange={(event) => updatePulseiraDraft('numero_pulseira', event.target.value)} />
            </Field>
            <Field label="Nome do participante">
              <input className={inputClass()} value={pulseiraDraft.nome_participante} onChange={(event) => updatePulseiraDraft('nome_participante', event.target.value)} />
            </Field>
            <Field label="Telefone do participante">
              <input className={inputClass()} value={pulseiraDraft.telefone_participante} onChange={(event) => updatePulseiraDraft('telefone_participante', event.target.value)} />
            </Field>
            <Field label="Status da pulseira">
              <select className={inputClass()} value={pulseiraDraft.status_pulseira} onChange={(event) => updatePulseiraDraft('status_pulseira', event.target.value)}>
                <option value="nao_entregue">Nao entregue</option>
                <option value="entregue">Entregue</option>
              </select>
            </Field>
            <Field label="Entrou no evento">
              <select className={inputClass()} value={pulseiraDraft.entrou_evento} onChange={(event) => updatePulseiraDraft('entrou_evento', event.target.value)}>
                {yesNoOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Observacao" span>
              <textarea className={`${inputClass()} min-h-24 resize-y`} value={pulseiraDraft.observacao} onChange={(event) => updatePulseiraDraft('observacao', event.target.value)} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button className="inline-flex items-center gap-2 rounded-md border border-line px-4 py-2 text-sm font-semibold text-slate-700" type="button" onClick={() => setPulseiraModalOpen(false)} disabled={saving}>
              <X size={16} />
              Cancelar
            </button>
            <button className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-70" type="submit" disabled={saving}>
              <Save size={16} />
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(analysis)} title="Leitura automatica do comprovante" onClose={() => setAnalysis(null)}>
        {analysis ? (
          <div className="space-y-4">
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700">
              Leitura automatica pode conter erros. Confira antes de salvar.
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {[
                ['Valor sugerido', analysis.result.valor_sugerido ? formatCurrency(analysis.result.valor_sugerido) : '-'],
                ['Data sugerida', humanize(analysis.result.data_sugerida)],
                ['Forma sugerida', humanize(analysis.result.forma_pagamento_sugerida)],
                ['Pagador sugerido', humanize(analysis.result.pagador_sugerido)],
                ['Recebedor sugerido', humanize(analysis.result.recebedor_sugerido)],
                ['ID transacao', humanize(analysis.result.id_transacao_sugerido)],
                ['Qtd. ingressos', humanize(analysis.result.quantidade_ingressos_sugerida)],
                ['Confianca', analysis.result.confianca ?? 0]
              ].map(([label, value]) => (
                <div key={label} className="rounded-md border border-line bg-slate-50 px-3 py-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{value}</p>
                </div>
              ))}
            </div>
            {analysis.result.avisos?.length ? (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                {analysis.result.avisos.map((aviso) => (
                  <p key={aviso}>{aviso}</p>
                ))}
              </div>
            ) : null}
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Texto bruto extraido</p>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-line bg-slate-950 p-3 text-xs text-slate-100">
                {analysis.result.texto_extraido || 'Nenhum texto extraido.'}
              </pre>
            </div>
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button className="inline-flex items-center gap-2 rounded-md border border-line px-4 py-2 text-sm font-semibold text-slate-700" type="button" onClick={() => setAnalysis(null)}>
                <X size={16} />
                Cancelar
              </button>
              <button className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white" type="button" onClick={applyAnalysis}>
                <CheckCircle2 size={16} />
                Aplicar dados sugeridos
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.type === 'cancelCompra'
            ? 'Cancelar compra'
            : confirmTarget?.type === 'cancelPulseira'
              ? 'Cancelar pulseira'
              : 'Remover comprovante'
        }
        message={
          confirmTarget?.type === 'cancelCompra'
            ? 'Esta compra sera marcada como cancelada e as pulseiras pagantes vinculadas tambem serao canceladas. O comprovante nao sera apagado automaticamente.'
            : confirmTarget?.type === 'cancelPulseira'
              ? 'Esta pulseira sera marcada como cancelada, sem exclusao definitiva.'
              : 'O arquivo fisico do comprovante sera apagado e o banco sera limpo. Confirma?'
        }
        confirmLabel={confirmTarget?.type === 'removeComprovante' ? 'Remover' : 'Cancelar registro'}
        loading={saving}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={runConfirmAction}
      />
    </>
  );
}
