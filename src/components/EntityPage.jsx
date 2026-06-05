import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Paperclip, Plus, RefreshCcw, Save, Search, Trash2, X } from 'lucide-react';
import { api } from '../services/api';
import { humanize } from '../services/formatters';
import ConfirmDialog from './ConfirmDialog';
import DataTable from './DataTable';
import FormInput from './FormInput';
import Modal from './Modal';
import PageHeader from './PageHeader';
import SelectInput from './SelectInput';

function buildEmptyRecord(fields) {
  return fields.reduce((record, field) => {
    record[field.name] = field.defaultValue ?? '';
    return record;
  }, {});
}

function getOptionLabel(option) {
  return typeof option === 'string' ? humanize(option) : option.label;
}

function getOptionValue(option) {
  return typeof option === 'string' ? option : option.value;
}

function getFileName(path) {
  if (!path) return '';
  return String(path).split(/[\\/]/).pop();
}

function supportsComprovante(endpoint) {
  return endpoint === '/ingressos' || endpoint === '/financeiro';
}

export default function EntityPage({ config }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({});
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState(() => buildEmptyRecord(config.fields));
  const [attachments, setAttachments] = useState({});
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  async function loadRows() {
    setLoading(true);
    setError('');
    try {
      const data = await api.list(config.endpoint);
      setRows(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setFilterValues({});
    loadRows();
  }, [config.endpoint]);

  const filterConfigs = useMemo(() => {
    if (config.filters?.length) return config.filters;
    if (config.statusFilter) {
      return [{ field: config.statusFilter, label: config.statusFilterLabel || 'Status' }];
    }
    return [];
  }, [config.filters, config.statusFilter, config.statusFilterLabel]);

  const filterOptions = useMemo(() => {
    return filterConfigs.map((filter) => {
      const field = config.fields.find((item) => item.name === filter.field);
      if (field?.options?.length) {
        return {
          ...filter,
          options: field.options.map((option) => ({
            value: getOptionValue(option),
            label: getOptionLabel(option)
          }))
        };
      }

      const uniqueValues = [...new Set(rows.map((row) => row[filter.field]).filter(Boolean))];
      return {
        ...filter,
        options: uniqueValues.sort().map((value) => ({ value, label: humanize(value) }))
      };
    });
  }, [config.fields, filterConfigs, rows]);

  const filteredRows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return rows.filter((row) => {
      const matchesText =
        !normalizedSearch ||
        config.searchFields.some((field) => String(row[field] ?? '').toLowerCase().includes(normalizedSearch));
      const matchesFilters = filterConfigs.every((filter) => {
        const selected = filterValues[filter.field];
        return !selected || row[filter.field] === selected;
      });
      return matchesText && matchesFilters;
    });
  }, [config.searchFields, filterConfigs, filterValues, rows, search]);

  const attachmentFields = useMemo(() => config.fields.filter((field) => field.type === 'attachment'), [config.fields]);

  function buildPayload() {
    const attachmentNames = new Set(attachmentFields.map((field) => field.name));
    return Object.fromEntries(Object.entries(draft).filter(([name]) => !attachmentNames.has(name)));
  }

  function openCreate() {
    setEditing(null);
    setDraft(buildEmptyRecord(config.fields));
    setAttachments({});
    setModalOpen(true);
  }

  function openEdit(row) {
    setEditing(row);
    const nextDraft = buildEmptyRecord(config.fields);
    config.fields.forEach((field) => {
      nextDraft[field.name] = row[field.name] ?? field.defaultValue ?? '';
    });
    setDraft(nextDraft);
    setAttachments({});
    setModalOpen(true);
  }

  function updateDraft(name, value) {
    setDraft((current) => ({ ...current, [name]: value }));
  }

  function updateAttachment(name, file) {
    setAttachments((current) => ({ ...current, [name]: file || null }));
  }

  async function saveRecord(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    let savedRecord = null;

    try {
      const payload = buildPayload();
      if (editing) {
        savedRecord = await api.update(config.endpoint, editing.id, payload);
      } else {
        savedRecord = await api.create(config.endpoint, payload);
      }

      for (const field of attachmentFields) {
        const file = attachments[field.name];
        if (file && supportsComprovante(config.endpoint) && field.name === 'comprovante_path') {
          savedRecord = await api.uploadComprovante(config.endpoint, savedRecord.id, file);
        }
      }

      setModalOpen(false);
      setEditing(null);
      setAttachments({});
      await loadRows();
    } catch (err) {
      if (savedRecord && !editing) {
        setEditing(savedRecord);
        const nextDraft = buildEmptyRecord(config.fields);
        config.fields.forEach((field) => {
          nextDraft[field.name] = savedRecord[field.name] ?? field.defaultValue ?? '';
        });
        setDraft(nextDraft);
        await loadRows();
      }

      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function viewAttachment() {
    if (!editing?.id || !supportsComprovante(config.endpoint)) return;
    window.open(api.comprovanteUrl(config.endpoint, editing.id), '_blank', 'noopener,noreferrer');
  }

  async function removeAttachment(field) {
    if (!editing?.id || !supportsComprovante(config.endpoint)) return;
    const recordName = config.endpoint === '/financeiro' ? 'lancamento financeiro' : 'ingresso';
    const confirmed = window.confirm(`Remover o comprovante deste ${recordName}? O arquivo anexado sera apagado.`);
    if (!confirmed) return;

    setSaving(true);
    setError('');
    try {
      const updated = await api.removeComprovante(config.endpoint, editing.id);
      setEditing(updated);
      setDraft((current) => ({ ...current, [field.name]: updated?.[field.name] ?? '' }));
      setAttachments((current) => ({ ...current, [field.name]: null }));
      await loadRows();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;

    setSaving(true);
    setError('');
    try {
      await api.remove(config.endpoint, deleteTarget.id);
      setDeleteTarget(null);
      await loadRows();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title={config.title} subtitle={config.subtitle}>
        <button
          className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          type="button"
          onClick={loadRows}
          disabled={loading}
        >
          <RefreshCcw size={16} />
          {loading ? 'Atualizando...' : 'Atualizar'}
        </button>
        <button
          className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand/90"
          type="button"
          onClick={openCreate}
        >
          <Plus size={16} />
          Novo
        </button>
      </PageHeader>

      {error ? (
        <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {error}
        </div>
      ) : null}

      <section className="mb-4 flex flex-col gap-3 rounded-lg border border-line bg-white p-4 shadow-sm lg:flex-row lg:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
          <input
            className="w-full rounded-md border border-line bg-white py-2 pl-9 pr-3 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
            placeholder="Buscar por texto"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        {filterOptions.map((filter) =>
          filter.options.length ? (
            <select
              key={filter.field}
              className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20 lg:w-56"
              value={filterValues[filter.field] || ''}
              onChange={(event) =>
                setFilterValues((current) => ({
                  ...current,
                  [filter.field]: event.target.value
                }))
              }
            >
              <option value="">{filter.label}: todos</option>
              {filter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : null
        )}
      </section>

      <DataTable
        columns={config.columns}
        rows={filteredRows}
        loading={loading}
        onEdit={openEdit}
        onDelete={(row) => setDeleteTarget(row)}
        deleteLabel={config.deleteLabel || 'Excluir'}
      />

      <Modal open={modalOpen} title={editing ? `Editar ${config.title}` : `Novo ${config.title}`} onClose={() => setModalOpen(false)}>
        <form className="space-y-5" onSubmit={saveRecord}>
          {error ? (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              {error}
            </div>
          ) : null}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {config.fields.map((field) => {
              if (field.type === 'attachment') {
                const selectedFile = attachments[field.name];
                const existingFile = draft[field.name];
                const hasExistingFile = Boolean(existingFile);
                const fileName = selectedFile?.name || getFileName(existingFile);
                const inputId = `attachment-${field.name}`;
                const isIngressoPagoSemComprovante =
                  config.endpoint === '/ingressos' &&
                  field.name === 'comprovante_path' &&
                  draft.status_pagamento === 'pago' &&
                  !hasExistingFile &&
                  !selectedFile;
                const isDespesaConfirmadaSemComprovante =
                  config.endpoint === '/financeiro' &&
                  field.name === 'comprovante_path' &&
                  draft.tipo === 'despesa' &&
                  draft.status === 'confirmado' &&
                  !hasExistingFile &&
                  !selectedFile;
                const warningMessage = isDespesaConfirmadaSemComprovante
                  ? 'Despesa confirmada sem comprovante anexado.'
                  : 'Pagamento marcado como pago sem comprovante anexado.';
                const shouldWarnMissing = isIngressoPagoSemComprovante || isDespesaConfirmadaSemComprovante;

                return (
                  <div key={field.name} className={field.span === 2 ? 'md:col-span-2' : ''}>
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{field.label}</span>
                      <div className="flex flex-col gap-2 rounded-md border border-line bg-white p-3 sm:flex-row sm:items-center">
                        <input
                          id={inputId}
                          className="sr-only"
                          type="file"
                          accept={field.accept || '.jpg,.jpeg,.png,.pdf'}
                          onChange={(event) => updateAttachment(field.name, event.target.files?.[0])}
                        />
                        <label
                          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-line bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                          htmlFor={inputId}
                        >
                          <Paperclip size={16} />
                          Escolher arquivo
                        </label>
                        <span className="min-w-0 flex-1 truncate text-sm text-slate-600">
                          {fileName || 'Nenhum arquivo anexado'}
                        </span>
                      </div>
                    </div>

                    {hasExistingFile ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                          type="button"
                          onClick={viewAttachment}
                        >
                          <ExternalLink size={15} />
                          Ver comprovante
                        </button>
                        <button
                          className="inline-flex items-center gap-2 rounded-md border border-rose-200 bg-white px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-70"
                          type="button"
                          onClick={() => removeAttachment(field)}
                          disabled={saving}
                        >
                          <Trash2 size={15} />
                          Remover comprovante
                        </button>
                      </div>
                    ) : null}

                    {shouldWarnMissing ? (
                      <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                        {warningMessage}
                      </p>
                    ) : null}

                    <p className="mt-2 text-xs text-slate-500">Opcional. Aceita JPG, PNG ou PDF.</p>
                  </div>
                );
              }

              const Component = field.type === 'select' ? SelectInput : FormInput;
              return (
                <div key={field.name} className={field.span === 2 ? 'md:col-span-2' : ''}>
                  <Component field={field} value={draft[field.name]} onChange={updateDraft} />
                </div>
              );
            })}
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button
              className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              <X size={16} />
              Cancelar
            </button>
            <button
              className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-70"
              type="submit"
              disabled={saving}
            >
              <Save size={16} />
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={config.deleteTitle || 'Excluir registro'}
        message={
          config.deleteMessage ||
          `Confirmar exclusao definitiva de "${deleteTarget?.[config.primaryField] || 'registro'}"? Esta acao nao pode ser desfeita.`
        }
        confirmLabel={config.deleteConfirmLabel || 'Excluir'}
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
