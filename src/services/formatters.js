export function formatCurrency(value) {
  const number = Number(value || 0);
  return number.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

export function formatNumber(value) {
  if (value === null || value === undefined || value === '') return '-';
  return Number(value).toLocaleString('pt-BR');
}

export function humanize(value) {
  if (value === null || value === undefined || value === '') return '-';

  const labels = {
    nao: 'Nao',
    sim: 'Sim',
    nao_entregue: 'Nao entregue',
    nao_retirado: 'Nao retirado',
    cartao: 'Cartao',
    doacao: 'Doacao',
    doacoes: 'Doacoes',
    almoco: 'Almoco',
    leilao: 'Leilao',
    descartaveis: 'Descartaveis',
    media: 'Media',
    consumidor: 'Consumidor',
    voluntario_funcionario: 'Voluntario/Funcionario',
    pagante: 'Pagante',
    equipe: 'Equipe',
    cortesia: 'Cortesia',
    nao_informado: 'Nao informado',
    status_recebimento: 'Status recebimento',
    resultado_final: 'Resultado final',
    sobrou: 'Sobrou',
    descartado: 'Descartado',
    devolvido: 'Devolvido',
    aberto: 'Aberto',
    em_andamento: 'Em andamento',
    resolvido: 'Resolvido',
    com_comprovante: 'Com comprovante',
    sem_comprovante: 'Sem comprovante'
  };

  if (labels[value]) return labels[value];

  return String(value)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function formatDateTime(value) {
  if (!value) return '-';
  const normalized = String(value).replace(' ', 'T');
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('pt-BR');
}
