const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { db, dbPath, TABLES } = require('./db.cjs');
const createCrudRouter = require('./routes/crud.cjs');

const app = express();
const PORT = process.env.PORT || 3333;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

const comprovantesDir = path.join(__dirname, 'uploads', 'comprovantes');
const comprovantesIngressosDir = path.join(comprovantesDir, 'ingressos');
const comprovantesComprasIngressosDir = path.join(comprovantesDir, 'compras-ingressos');
const comprovantesAnaliseTempDir = path.join(comprovantesDir, 'analises-temp');
const allowedComprovanteExtensions = new Set(['.jpg', '.jpeg', '.png', '.pdf']);
fs.mkdirSync(comprovantesDir, { recursive: true });
fs.mkdirSync(comprovantesIngressosDir, { recursive: true });
fs.mkdirSync(comprovantesComprasIngressosDir, { recursive: true });
fs.mkdirSync(comprovantesAnaliseTempDir, { recursive: true });

function safeFileBase(name) {
  return String(name || 'comprovante')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'comprovante';
}

function getIngressoById(id) {
  return db.prepare('SELECT * FROM ingressos WHERE id = ?').get(id);
}

function getFinanceiroById(id) {
  return db.prepare('SELECT * FROM financeiro WHERE id = ?').get(id);
}

function getCompraIngressoById(id) {
  return db
    .prepare(
      `SELECT
        c.*,
        COALESCE(p.pulseiras_geradas, 0) AS pulseiras_geradas,
        COALESCE(p.participantes_nomeados, 0) AS participantes_nomeados,
        COALESCE(p.pessoas_entraram, 0) AS pessoas_entraram
       FROM compras_ingressos c
       LEFT JOIN (
        SELECT
          compra_id,
          COUNT(*) AS pulseiras_geradas,
          SUM(CASE WHEN nome_participante IS NOT NULL AND nome_participante != '' THEN 1 ELSE 0 END) AS participantes_nomeados,
          SUM(CASE WHEN entrou_evento = 'sim' THEN 1 ELSE 0 END) AS pessoas_entraram
        FROM pulseiras
        WHERE cancelado = 0
        GROUP BY compra_id
       ) p ON p.compra_id = c.id
       WHERE c.id = ?`
    )
    .get(id);
}

function getPulseiraById(id) {
  return db
    .prepare(
      `SELECT
        p.*,
        c.codigo_compra,
        c.comprador_nome,
        c.status_pagamento AS compra_status_pagamento
       FROM pulseiras p
       LEFT JOIN compras_ingressos c ON c.id = p.compra_id
       WHERE p.id = ?`
    )
    .get(id);
}

function getComprovanteFilename(row) {
  if (!row?.comprovante_path) return null;
  return path.basename(row.comprovante_path);
}

function getComprovantePath(row, dir = comprovantesIngressosDir) {
  const filename = getComprovanteFilename(row);
  if (!filename) return null;

  const baseDir = path.resolve(dir);
  const filePath = path.resolve(path.join(baseDir, filename));
  if (!filePath.startsWith(baseDir)) return null;
  return filePath;
}

function removeLocalFile(filePath) {
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

function parseNumberInput(value) {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;

  const text = String(value).trim();
  if (!text) return 0;

  const sanitized = text.replace(/[^\d,.-]/g, '');
  const lastComma = sanitized.lastIndexOf(',');
  const lastDot = sanitized.lastIndexOf('.');
  const decimalSeparator = lastComma > lastDot ? ',' : '.';
  const normalized =
    decimalSeparator === ','
      ? sanitized.replace(/\./g, '').replace(',', '.')
      : sanitized.replace(/,/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseIntegerInput(value) {
  return Math.trunc(parseNumberInput(value));
}

function normalizeCancelado(value) {
  if (value === true || value === 1 || value === '1' || value === 'sim') return 1;
  return 0;
}

const paymentMethods = new Set(['dinheiro', 'pix', 'cartao', 'outro', 'nao_informado']);
const paymentStatuses = new Set(['pago', 'pendente', 'cancelado']);
const pulseiraTypes = new Set(['pagante', 'equipe', 'cortesia']);
const pulseiraStatuses = new Set(['entregue', 'nao_entregue']);
const yesNoValues = new Set(['sim', 'nao']);

function normalizeCompraPayload(data = {}, existing = {}) {
  const quantidade = Object.prototype.hasOwnProperty.call(data, 'quantidade_ingressos')
    ? parseIntegerInput(data.quantidade_ingressos)
    : parseIntegerInput(existing.quantidade_ingressos || 1);
  const valorUnitario = Object.prototype.hasOwnProperty.call(data, 'valor_unitario')
    ? parseNumberInput(data.valor_unitario)
    : parseNumberInput(existing.valor_unitario);
  const hasValorTotal = Object.prototype.hasOwnProperty.call(data, 'valor_total') && data.valor_total !== '';
  const valorTotal = hasValorTotal ? parseNumberInput(data.valor_total) : quantidade * valorUnitario;

  return {
    codigo_compra: data.codigo_compra ?? existing.codigo_compra ?? null,
    comprador_nome: data.comprador_nome ?? existing.comprador_nome ?? '',
    comprador_telefone: data.comprador_telefone ?? existing.comprador_telefone ?? null,
    responsavel_venda: data.responsavel_venda ?? existing.responsavel_venda ?? null,
    quantidade_ingressos: quantidade,
    valor_unitario: valorUnitario,
    valor_total: valorTotal,
    forma_pagamento: data.forma_pagamento ?? existing.forma_pagamento ?? 'nao_informado',
    status_pagamento: data.status_pagamento ?? existing.status_pagamento ?? 'pendente',
    comprovante_path: existing.comprovante_path ?? null,
    data_pagamento: data.data_pagamento ?? existing.data_pagamento ?? null,
    id_transacao: data.id_transacao ?? existing.id_transacao ?? null,
    observacao: data.observacao ?? existing.observacao ?? null,
    cancelado: Object.prototype.hasOwnProperty.call(data, 'cancelado') ? normalizeCancelado(data.cancelado) : normalizeCancelado(existing.cancelado)
  };
}

function validateCompra(payload) {
  const errors = [];
  const warnings = [];

  if (!String(payload.comprador_nome || '').trim()) errors.push('comprador_nome');
  if (payload.quantidade_ingressos < 1) errors.push('quantidade_ingressos deve ser pelo menos 1.');
  if (payload.valor_unitario < 0) errors.push('valor_unitario nao pode ser negativo.');
  if (payload.valor_total < 0) errors.push('valor_total nao pode ser negativo.');
  if (!paymentMethods.has(payload.forma_pagamento) || payload.forma_pagamento === 'pendente') {
    errors.push('forma_pagamento invalida.');
  }
  if (!paymentStatuses.has(payload.status_pagamento)) errors.push('status_pagamento invalido.');
  if (payload.status_pagamento === 'pago' && payload.forma_pagamento === 'nao_informado') {
    warnings.push('Pagamento pago com forma de pagamento nao informada.');
  }

  return { errors, warnings };
}

function normalizePulseiraPayload(data = {}, existing = {}) {
  return {
    compra_id:
      data.compra_id === '' || data.compra_id === null
        ? null
        : Object.prototype.hasOwnProperty.call(data, 'compra_id')
          ? parseIntegerInput(data.compra_id)
          : existing.compra_id ?? null,
    numero_pulseira: data.numero_pulseira ?? existing.numero_pulseira ?? null,
    nome_participante: data.nome_participante ?? existing.nome_participante ?? null,
    telefone_participante: data.telefone_participante ?? existing.telefone_participante ?? null,
    tipo_pulseira: data.tipo_pulseira ?? existing.tipo_pulseira ?? 'pagante',
    status_pulseira: data.status_pulseira ?? existing.status_pulseira ?? 'nao_entregue',
    entrou_evento: data.entrou_evento ?? existing.entrou_evento ?? 'nao',
    observacao: data.observacao ?? existing.observacao ?? null,
    cancelado: Object.prototype.hasOwnProperty.call(data, 'cancelado') ? normalizeCancelado(data.cancelado) : normalizeCancelado(existing.cancelado)
  };
}

function validatePulseira(payload) {
  const errors = [];
  if (!pulseiraTypes.has(payload.tipo_pulseira)) errors.push('tipo_pulseira invalido.');
  if (!pulseiraStatuses.has(payload.status_pulseira)) errors.push('status_pulseira invalido.');
  if (!yesNoValues.has(payload.entrou_evento)) errors.push('entrou_evento invalido.');
  if (payload.tipo_pulseira === 'pagante' && !payload.compra_id) errors.push('Pulseira pagante deve estar vinculada a uma compra.');
  if (payload.compra_id) {
    const compra = db.prepare('SELECT id, cancelado FROM compras_ingressos WHERE id = ?').get(payload.compra_id);
    if (!compra || compra.cancelado) errors.push('Compra vinculada nao encontrada ou cancelada.');
  }
  return errors;
}

function syncPagantePulseiras(compraId) {
  const compra = db.prepare('SELECT * FROM compras_ingressos WHERE id = ?').get(compraId);
  if (!compra || compra.cancelado || compra.status_pagamento === 'cancelado') {
    return { created: 0, cancelled: 0, warnings: ['Compra nao encontrada ou cancelada.'] };
  }

  const target = Math.max(1, parseIntegerInput(compra.quantidade_ingressos));
  const activeRows = db
    .prepare(
      `SELECT id, numero_pulseira, nome_participante
       FROM pulseiras
       WHERE compra_id = ? AND tipo_pulseira = 'pagante' AND cancelado = 0
       ORDER BY id`
    )
    .all(compraId);

  const transaction = db.transaction(() => {
    let created = 0;
    let cancelled = 0;
    const warnings = [];

    if (activeRows.length < target) {
      const insert = db.prepare(`
        INSERT INTO pulseiras (
          compra_id,
          numero_pulseira,
          nome_participante,
          telefone_participante,
          tipo_pulseira,
          status_pulseira,
          entrou_evento,
          observacao,
          cancelado
        )
        VALUES (?, NULL, NULL, NULL, 'pagante', 'nao_entregue', 'nao', NULL, 0)
      `);
      for (let index = activeRows.length; index < target; index += 1) {
        insert.run(compraId);
        created += 1;
      }
    }

    if (activeRows.length > target) {
      const extras = [...activeRows].reverse().slice(0, activeRows.length - target);
      const cancellable = extras.filter((row) => !row.numero_pulseira && !row.nome_participante);
      cancellable.forEach((row) => {
        db.prepare('UPDATE pulseiras SET cancelado = 1 WHERE id = ?').run(row.id);
        cancelled += 1;
      });

      if (cancelled < extras.length) {
        warnings.push('Quantidade reduzida, mas algumas pulseiras com dados preenchidos nao foram canceladas automaticamente.');
      }
    }

    return { created, cancelled, warnings };
  });

  return transaction();
}

function comprovanteFileFilter(req, file, callback) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!allowedComprovanteExtensions.has(ext)) {
    callback(new Error('Tipo de arquivo nao permitido. Use JPG, PNG ou PDF.'));
    return;
  }

  callback(null, true);
}

const comprovanteUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, callback) => {
      callback(null, comprovantesIngressosDir);
    },
    filename: (req, file, callback) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const base = safeFileBase(path.basename(file.originalname || 'comprovante', ext));
      callback(null, `ingresso-${req.params.id}-${Date.now()}-${base}${ext}`);
    }
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: comprovanteFileFilter
});

const financeiroComprovanteUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, callback) => {
      callback(null, comprovantesDir);
    },
    filename: (req, file, callback) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      callback(null, `comprovante-financeiro-${req.params.id}-${timestamp}${ext}`);
    }
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: comprovanteFileFilter
});

const compraIngressoComprovanteUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, callback) => {
      callback(null, comprovantesComprasIngressosDir);
    },
    filename: (req, file, callback) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      callback(null, `comprovante-compra-ingressos-${req.params.id}-${timestamp}${ext}`);
    }
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: comprovanteFileFilter
});

const analiseComprovanteUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, callback) => {
      callback(null, comprovantesAnaliseTempDir);
    },
    filename: (req, file, callback) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const base = safeFileBase(path.basename(file.originalname || 'comprovante', ext));
      callback(null, `analise-${Date.now()}-${base}${ext}`);
    }
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: comprovanteFileFilter
});

function sum(sql, params = []) {
  const statement = db.prepare(sql);
  const row = Array.isArray(params) ? statement.get(...params) : statement.get(params);
  return Number(row?.total || 0);
}

function count(sql, params = []) {
  const statement = db.prepare(sql);
  const row = Array.isArray(params) ? statement.get(...params) : statement.get(params);
  return Number(row?.total || 0);
}

function numericExpr(column) {
  return `CAST(REPLACE(COALESCE(${column}, 0), ',', '.') AS REAL)`;
}

function getDashboardData() {
  const receitaConfirmada = sum(
    `SELECT COALESCE(SUM(${numericExpr('valor')}), 0) AS total FROM financeiro WHERE tipo = 'receita' AND status = 'confirmado'`
  );
  const despesaConfirmada = sum(
    `SELECT COALESCE(SUM(${numericExpr('valor')}), 0) AS total FROM financeiro WHERE tipo = 'despesa' AND status = 'confirmado'`
  );
  const receitasPendentes = sum(
    `SELECT COALESCE(SUM(${numericExpr('valor')}), 0) AS total FROM financeiro WHERE tipo = 'receita' AND status = 'pendente'`
  );
  const ingressosPendentesValor = sum(
    `SELECT COALESCE(SUM(${numericExpr('valor_total')}), 0) AS total FROM compras_ingressos WHERE status_pagamento = 'pendente' AND cancelado = 0`
  );
  const leilaoPendenteValor = sum(
    `SELECT COALESCE(SUM(${numericExpr('valor_arrematado')}), 0) AS total FROM leilao WHERE status_pagamento = 'pendente'`
  );
  const despesasPendentes = sum(
    `SELECT COALESCE(SUM(${numericExpr('valor')}), 0) AS total FROM financeiro WHERE tipo = 'despesa' AND status = 'pendente'`
  );
  const ingressosPagos = count(
    `SELECT COUNT(*) AS total
     FROM pulseiras p
     INNER JOIN compras_ingressos c ON c.id = p.compra_id
     WHERE p.tipo_pulseira = 'pagante'
       AND p.cancelado = 0
       AND c.cancelado = 0
       AND c.status_pagamento = 'pago'`
  );
  const valorIngressosPagos = sum(
    `SELECT COALESCE(SUM(${numericExpr('valor_total')}), 0) AS total
     FROM compras_ingressos
     WHERE status_pagamento = 'pago' AND cancelado = 0`
  );
  const doacoesEstimadas = sum(
    `SELECT COALESCE(SUM(${numericExpr('valor_estimado')}), 0) AS total FROM doacoes WHERE COALESCE(status_recebimento, 'prometido') != 'cancelado'`
  );
  const leilaoPago = sum(
    `SELECT COALESCE(SUM(${numericExpr('valor_arrematado')}), 0) AS total FROM leilao WHERE status_pagamento = 'pago'`
  );
  const fichasBarVendido = sum(
    `SELECT COALESCE(SUM(${numericExpr('valor_unitario')} * ${numericExpr('quantidade_vendida')}), 0) AS total FROM fichas`
  );

  const pendencias = {
    ingressosPendentes: db
      .prepare(
        "SELECT id, codigo_compra, comprador_nome, quantidade_ingressos, valor_total, responsavel_venda FROM compras_ingressos WHERE status_pagamento = 'pendente' AND cancelado = 0 ORDER BY id DESC LIMIT 8"
      )
      .all(),
    doacoesPrometidas: db
      .prepare(
        "SELECT id, codigo, doador, item, quantidade, unidade FROM doacoes WHERE status_recebimento = 'prometido' ORDER BY id DESC LIMIT 8"
      )
      .all(),
    leilaoNaoPago: db
      .prepare(
        "SELECT id, codigo_lote, item, comprador, valor_arrematado FROM leilao WHERE status_pagamento = 'pendente' ORDER BY id DESC LIMIT 8"
      )
      .all(),
    leilaoNaoRetirado: db
      .prepare(
        "SELECT id, codigo_lote, item, comprador, status_pagamento FROM leilao WHERE status_retirada = 'nao_retirado' AND status_pagamento != 'cancelado' ORDER BY id DESC LIMIT 8"
      )
      .all(),
    despesasPendentes: db
      .prepare(
        "SELECT id, categoria, descricao, valor, responsavel FROM financeiro WHERE tipo = 'despesa' AND status = 'pendente' ORDER BY id DESC LIMIT 8"
      )
      .all(),
    pendenciasAbertas: db
      .prepare(
        "SELECT id, setor, descricao, responsavel, prioridade, status FROM ocorrencias WHERE status != 'resolvido' ORDER BY id DESC LIMIT 8"
      )
      .all()
  };

  const itensPendentes = Object.values(pendencias).reduce((total, rows) => total + rows.length, 0);
  pendencias.ocorrenciasNaoResolvidas = pendencias.pendenciasAbertas;

  return {
    resumo: {
      receitaConfirmada,
      despesaConfirmada,
      lucroLiquido: receitaConfirmada - despesaConfirmada,
      receitaConfirmadaFinanceiro: receitaConfirmada,
      despesaConfirmadaFinanceiro: despesaConfirmada,
      lucroLiquidoFinanceiro: receitaConfirmada - despesaConfirmada,
      valoresPendentesReceber: receitasPendentes,
      valoresPendentesReceberFinanceiro: receitasPendentes,
      valoresPendentesReceberOperacional: ingressosPendentesValor + leilaoPendenteValor,
      valoresPendentesPagar: despesasPendentes,
      valoresPendentesPagarFinanceiro: despesasPendentes,
      totalIngressosVendidos: ingressosPagos,
      totalArrecadadoIngressos: valorIngressosPagos,
      totalArrecadadoIngressosOperacional: valorIngressosPagos,
      totalPulseirasConsumidores: count(
        "SELECT COUNT(*) AS total FROM pulseiras WHERE tipo_pulseira = 'pagante' AND cancelado = 0"
      ),
      totalPulseirasEquipe: count(
        "SELECT COUNT(*) AS total FROM pulseiras WHERE tipo_pulseira = 'equipe' AND cancelado = 0"
      ),
      totalPulseirasCortesia: count(
        "SELECT COUNT(*) AS total FROM pulseiras WHERE tipo_pulseira = 'cortesia' AND cancelado = 0"
      ),
      pessoasPresentes: count(
        "SELECT COUNT(*) AS total FROM pulseiras WHERE entrou_evento = 'sim' AND cancelado = 0"
      ),
      totalEstimadoDoacoes: doacoesEstimadas,
      totalArrecadadoLeilao: leilaoPago,
      totalArrecadadoLeilaoOperacional: leilaoPago,
      totalVendidoFichasBar: fichasBarVendido,
      totalVendidoFichasBarOperacional: fichasBarVendido,
      quantidadeDoacoesRecebidas: count(
        "SELECT COUNT(*) AS total FROM doacoes WHERE status_recebimento = 'recebido'"
      ),
      quantidadeItensPendentes: itensPendentes,
      quantidadeVoluntarios: count('SELECT COUNT(*) AS total FROM voluntarios')
    },
    pendencias
  };
}

function groupByCategoria(tipo) {
  return db
    .prepare(
      `SELECT COALESCE(categoria, 'outro') AS categoria, COALESCE(SUM(${numericExpr('valor')}), 0) AS total
       FROM financeiro
       WHERE tipo = ? AND status = 'confirmado'
       GROUP BY COALESCE(categoria, 'outro')
       ORDER BY total DESC`
    )
    .all(tipo);
}

function hasComprovanteSql() {
  return "comprovante_path IS NOT NULL AND comprovante_path != ''";
}

function missingComprovanteSql() {
  return "(comprovante_path IS NULL OR comprovante_path = '')";
}

function getComprovantesFinanceiroData() {
  return {
    lancamentosComComprovante: count(
      `SELECT COUNT(*) AS total FROM financeiro WHERE status != 'cancelado' AND ${hasComprovanteSql()}`
    ),
    lancamentosSemComprovante: count(
      `SELECT COUNT(*) AS total FROM financeiro WHERE status != 'cancelado' AND ${missingComprovanteSql()}`
    ),
    despesasConfirmadasSemComprovante: count(
      `SELECT COUNT(*) AS total FROM financeiro WHERE tipo = 'despesa' AND status = 'confirmado' AND ${missingComprovanteSql()}`
    ),
    receitasConfirmadasSemComprovante: count(
      `SELECT COUNT(*) AS total FROM financeiro WHERE tipo = 'receita' AND status = 'confirmado' AND ${missingComprovanteSql()}`
    )
  };
}

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function parseBrazilianCurrency(value) {
  return parseNumberInput(value);
}

const DEFAULT_INGRESSO_VALOR_UNITARIO = 70;
const DEFAULT_INGRESSO_VALOR_UNITARIO_CENTS = DEFAULT_INGRESSO_VALOR_UNITARIO * 100;

function moneyToCents(value) {
  const parsed = parseNumberInput(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
}

const rejectedValueContextLabels = [
  'cpf',
  'cnpj',
  'agencia',
  'conta',
  'instituicao',
  'chave pix',
  'id',
  'identificador',
  'transacao',
  'autenticacao',
  'documento',
  'telefone',
  'data',
  'sac',
  'ouvidoria',
  'informacoes adicionais',
  'dados bancarios'
];

const mainValueContextLabels = [
  'valor',
  'valor pago',
  'valor enviado',
  'valor do pix',
  'total',
  'pix enviado',
  'pagamento enviado'
];

function findLineStartIndexes(text) {
  const indexes = [];
  let cursor = 0;
  String(text || '')
    .split(/\r?\n/)
    .forEach((line) => {
      indexes.push({ start: cursor, line });
      cursor += line.length + 1;
    });
  return indexes;
}

function getLineForIndex(lines, index) {
  let current = { ...(lines[0] || { start: 0, line: '' }), index: 0 };
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    if (line.start > index) break;
    current = { ...line, index: lineIndex };
  }
  return current;
}

function contextIncludesLabel(context, labels) {
  const normalized = normalizeText(context);
  return labels.some((label) => {
    const normalizedLabel = normalizeText(label);
    if (['id', 'sac'].includes(normalizedLabel)) {
      return new RegExp(`\\b${normalizedLabel}\\b`).test(normalized);
    }
    return normalized.includes(normalizedLabel);
  });
}

function hasRejectedValueContext(context) {
  return contextIncludesLabel(context, rejectedValueContextLabels);
}

function hasMainValueContext(context) {
  return contextIncludesLabel(context, mainValueContextLabels);
}

function getNearbyValueContext(lines, lineIndex, before = 2, after = 1) {
  const nearby = [];
  for (let index = Math.max(0, lineIndex - before); index <= Math.min(lines.length - 1, lineIndex + after); index += 1) {
    nearby.push(lines[index]?.line || '');
  }
  return nearby.join('\n');
}

function buildMoneyCandidates(text) {
  const valueText = String(text || '');
  const lines = findLineStartIndexes(valueText);
  const moneyPattern = /(?:R\$|RS)\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/gi;
  const candidates = [];
  let match;

  while ((match = moneyPattern.exec(valueText)) !== null) {
    const raw = match[0];
    const amount = match[1];
    const value = parseBrazilianCurrency(amount);
    const index = match.index;
    const lineInfo = getLineForIndex(lines, index);
    const line = lineInfo.line;
    const lineOffset = Math.max(0, index - lineInfo.start);
    const context = valueText.slice(Math.max(0, index - 45), Math.min(valueText.length, index + raw.length + 45));
    const nearbyContext = getNearbyValueContext(lines, lineInfo.index);
    const rejectionContext = [
      line.slice(Math.max(0, lineOffset - 45), lineOffset + raw.length),
      getNearbyValueContext(lines, lineInfo.index, 2, 0)
    ].join('\n');
    const normalizedLine = normalizeText(line);
    const normalizedBefore = normalizeText(valueText.slice(Math.max(0, index - 160), index));
    const normalizedNearby = normalizeText(nearbyContext);
    const rejected = hasRejectedValueContext(rejectionContext);
    const mainContext = hasMainValueContext([line, nearbyContext, normalizedBefore].join('\n'));
    const lineOnlyHasMoney = normalizeText(line)
      .replace(normalizeText(raw), '')
      .replace(/[^\w]/g, '')
      .trim() === '';
    const reasons = [];
    const rejectionReasons = [];
    let score = 0;

    if (index < 500) {
      score += 25;
      reasons.push('valor aparece no topo do comprovante');
    } else if (index < 1800) {
      score += 12;
      reasons.push('valor aparece na primeira parte do comprovante');
    }
    if (hasMainValueContext(normalizedLine)) {
      score += 55;
      reasons.push('linha contem contexto de valor principal');
    }
    if (hasMainValueContext(normalizedNearby) && !hasRejectedValueContext(normalizedNearby)) {
      score += 35;
      reasons.push('linhas proximas contem contexto de valor principal');
    }
    if (lineOnlyHasMoney && index < 800) {
      score += 20;
      reasons.push('valor isolado no topo');
    }
    if (normalizedBefore.includes('comprovante bb')) {
      score += 15;
      reasons.push('contexto comprovante bb');
    }
    if (normalizedBefore.includes('pix enviado')) {
      score += 25;
      reasons.push('contexto pix enviado');
    }
    if (value <= 0) rejectionReasons.push('valor invalido ou zerado');
    if (rejected) {
      score = 0;
      rejectionReasons.push('contexto sensivel: CPF/CNPJ/ID/documento/dados bancarios/rodape');
    }

    candidates.push({
      raw,
      value,
      index,
      line,
      context,
      score: Number(score.toFixed(2)),
      mainContext,
      rejected,
      reasons,
      rejectionReasons
    });
  }

  if (candidates.length === 1 && !candidates[0].rejected) {
    candidates[0].score += 15;
    candidates[0].reasons.push('unico valor monetario explicito encontrado');
  }

  return candidates;
}

function logComprovanteAnalysis(text, candidates, selected, reason) {
  if (process.env.NODE_ENV === 'production') return;
  console.info('[comprovantes/analisar] texto bruto extraido:', text);
  console.info(
    '[comprovantes/analisar] candidatos de valor:',
    candidates.map((candidate) => ({
      raw: candidate.raw,
      value: candidate.value,
      index: candidate.index,
      line: candidate.line,
      score: candidate.score,
      rejected: candidate.rejected,
      reasons: candidate.reasons,
      rejectionReasons: candidate.rejectionReasons
    }))
  );
  console.info('[comprovantes/analisar] candidato escolhido:', selected || null);
  console.info('[comprovantes/analisar] motivo:', reason);
}

function extractSuggestedValue(text) {
  return parseComprovanteOcrText(text).valorAnalysis;
  const candidates = buildMoneyCandidates(text);
  const validCandidates = candidates.filter((candidate) => !candidate.rejected && candidate.value > 0);
  const sortedCandidates = validCandidates.sort((a, b) => b.score - a.score || a.index - b.index);
  const selected = sortedCandidates[0] || null;

  if (!selected) {
    const reason = candidates.length
      ? 'todos os candidatos foram rejeitados por contexto ou valor invalido'
      : 'nenhum valor explicito com R$ ou RS foi encontrado';
    logComprovanteAnalysis(text, candidates, null, reason);
    return {
      value: null,
      avisos: ['Não foi possível identificar o valor com segurança.'],
      confidence: 0,
      candidates,
      selected: null
    };
  }

  const runnerUp = sortedCandidates[1] || null;
  const ambiguous =
    runnerUp &&
    selected.score - runnerUp.score < 20 &&
    (!selected.mainContext || !runnerUp.mainContext || Math.abs(selected.index - runnerUp.index) > 250);
  const highConfidence = selected.score >= 60 && !ambiguous;
  const reason = ambiguous
    ? `valor rejeitado por ambiguidade entre candidatos (${selected.raw} e ${runnerUp.raw})`
    : highConfidence
      ? `valor escolhido por contexto principal e pontuacao (${selected.score})`
      : `valor rejeitado por baixa confianca (${selected.score})`;
  logComprovanteAnalysis(text, candidates, highConfidence ? selected : null, reason);

  if (!highConfidence) {
    return {
      value: null,
      avisos: ['Não foi possível identificar o valor com segurança.'],
      confidence: selected.score / 100,
      candidates,
      selected: null
    };
  }

  return {
    value: selected.value,
    avisos: [],
    confidence: Math.min(1, selected.score / 100),
    candidates,
    selected
  };
}

function formatIsoDate(day, month, year) {
  const normalizedYear = Number(year) < 100 ? 2000 + Number(year) : Number(year);
  const date = new Date(Date.UTC(normalizedYear, Number(month) - 1, Number(day)));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function extractSuggestedDate(text) {
  const value = String(text || '');
  const numeric = value.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (numeric) return formatIsoDate(numeric[1], numeric[2], numeric[3]);

  const months = {
    jan: 1,
    janeiro: 1,
    fev: 2,
    fevereiro: 2,
    mar: 3,
    marco: 3,
    abr: 4,
    abril: 4,
    mai: 5,
    maio: 5,
    jun: 6,
    junho: 6,
    jul: 7,
    julho: 7,
    ago: 8,
    agosto: 8,
    set: 9,
    setembro: 9,
    out: 10,
    outubro: 10,
    nov: 11,
    novembro: 11,
    dez: 12,
    dezembro: 12
  };
  const literal = normalizeText(value).match(/\b(\d{1,2})\s+([a-z]+)\s+(\d{4})\b/);
  if (literal && months[literal[2]]) return formatIsoDate(literal[1], months[literal[2]], literal[3]);
  return null;
}

function extractValueNearLabels(text, labels) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (let index = 0; index < lines.length; index += 1) {
    const normalized = normalizeText(lines[index]);
    if (labels.some((label) => normalized.includes(label))) {
      const inline = lines[index].split(/[:\-]/).slice(1).join('-').trim();
      if (inline && inline.length > 2) return inline;
      if (lines[index + 1]) return lines[index + 1].trim();
    }
  }

  return null;
}

const universalPayerAliases = [
  'dados de quem fez a transacao',
  'dados de quem fez a transao',
  'quem fez a transacao',
  'quem fez a transao',
  'dados de quem fez a transação',
  'dados de quem pagou',
  'dados do pagador',
  'dados de origem',
  'quem pagou',
  'enviado por',
  'pagador',
  'origem',
  'remetente',
  'de'
];

const universalReceiverAliases = [
  'dados de quem recebeu',
  'dados do recebedor',
  'dados de destino',
  'recebedor',
  'destino',
  'beneficiario',
  'beneficiário',
  'para',
  'favorecido'
];

const universalNameForbiddenLabels = new Set([
  'nome',
  'cpf',
  'cnpj',
  'instituicao',
  'instituição',
  'agencia',
  'agência',
  'conta',
  'chave pix',
  'pagador',
  'recebedor',
  'origem',
  'destino',
  'beneficiario',
  'beneficiário',
  'remetente',
  'favorecido',
  'para',
  'de'
]);

const universalStopAliases = [
  ...universalPayerAliases,
  ...universalReceiverAliases,
  'cpf',
  'cnpj',
  'instituicao',
  'instituição',
  'agencia',
  'agência',
  'conta',
  'chave pix',
  'id',
  'identificador',
  'transacao',
  'transação',
  'autenticacao',
  'autenticação',
  'documento',
  'numero de controle',
  'telefone',
  'data',
  'valor',
  'valor pago',
  'valor enviado',
  'total',
  'informacoes adicionais',
  'informações adicionais',
  'dados bancarios',
  'dados bancários',
  'sac',
  'ouvidoria'
];

const universalValueLabels = [
  'valor',
  'valor pago',
  'valor enviado',
  'valor da transferencia',
  'valor da transferência',
  'valor da transacao',
  'valor da transação',
  'total'
];

const universalRejectedValueLabels = [
  'cpf',
  'cnpj',
  'telefone',
  'id',
  'identificador',
  'transacao',
  'transação',
  'autenticacao',
  'autenticação',
  'documento',
  'agencia',
  'agência',
  'conta',
  'chave pix',
  'dados bancarios',
  'dados bancários',
  'sac',
  'ouvidoria',
  'rodape',
  'rodapé',
  'informacoes adicionais',
  'informações adicionais'
];

function normalizeParserLabel(value) {
  return normalizeText(value).replace(/[:\-]/g, ' ').replace(/\s+/g, ' ').trim();
}

function compactParserLabel(value) {
  return normalizeText(value).replace(/[^a-z0-9]/g, '');
}

function createParserLines(text) {
  const lines = [];
  String(text || '')
    .split(/\r?\n/)
    .forEach((raw, index) => {
      const trimmed = raw.trim();
      if (!trimmed) return;
      lines.push({
        raw: trimmed,
        index,
        position: lines.length,
        normalized: normalizeParserLabel(trimmed)
      });
    });
  return lines;
}

function aliasMatchesLine(line, aliases) {
  const normalized = line.normalized ?? normalizeParserLabel(line);
  const compact = compactParserLabel(line.raw ?? line);
  const sortedAliases = [...aliases].sort((a, b) => normalizeText(b).length - normalizeText(a).length);

  for (const alias of sortedAliases) {
    const normalizedAlias = normalizeText(alias);
    const compactAlias = compactParserLabel(alias);
    if (normalized === normalizedAlias) {
      return { alias: normalizedAlias, remainder: '' };
    }
    if (normalized.startsWith(`${normalizedAlias} `)) {
      const raw = line.raw ?? String(line || '').trim();
      const wordCount = normalizedAlias.split(/\s+/).length;
      const remainder = raw
        .replace(new RegExp(`^(?:\\S+\\s+){${wordCount - 1}}\\S+\\s*[:\\-]?\\s*`, 'i'), '')
        .trim();
      return { alias: normalizedAlias, remainder };
    }
    if (normalizedAlias.length > 3 && normalized.includes(normalizedAlias)) {
      return { alias: normalizedAlias, remainder: '' };
    }
    if (compactAlias.length > 3 && compact.includes(compactAlias)) {
      return { alias: normalizedAlias, remainder: '' };
    }
  }

  return null;
}

function detectParserSection(line) {
  const receiver = aliasMatchesLine(line, universalReceiverAliases);
  if (receiver) return { role: 'receiver', ...receiver, lineIndex: line.index, position: line.position, raw: line.raw };
  const payer = aliasMatchesLine(line, universalPayerAliases);
  if (payer) return { role: 'payer', ...payer, lineIndex: line.index, position: line.position, raw: line.raw };
  return null;
}

function isParserStopLine(line) {
  if (line.normalized === 'nome') return false;
  return Boolean(detectParserSection(line)) || aliasMatchesLine(line, universalStopAliases);
}

function cleanUniversalNameFragment(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .replace(/^Nome\s*[:\-]?\s*/i, '')
    .replace(/^[\d*.\-/\s]+(?=\p{L})/u, '')
    .replace(/\s+CPF\b.*$/i, '')
    .replace(/\s+CNPJ\b.*$/i, '')
    .replace(/\s+Institui[cç][aã]o\b.*$/i, '')
    .replace(/\s+Ag[êe]ncia\b.*$/i, '')
    .replace(/\s+Conta\b.*$/i, '')
    .replace(/\s+Chave Pix\b.*$/i, '')
    .replace(/\s+ID\b.*$/i, '')
    .replace(/\s+Identificador\b.*$/i, '')
    .replace(/\s+Transa[cç][aã]o\b.*$/i, '')
    .replace(/\s+Autentica[cç][aã]o\b.*$/i, '')
    .replace(/\s+Documento\b.*$/i, '')
    .replace(/\s+Data\b.*$/i, '')
    .trim();
}

function looksLikeInstitutionOrBank(value) {
  const normalized = normalizeParserLabel(value);
  return /\b(banco|brasil|bb|caixa|itau|bradesco|santander|sicredi|sicoob|nubank|mercado pago|picpay|instituicao|instituicao financeira|hospital)\b/.test(
    normalized
  );
}

function getNameRejectionReasons(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  const normalized = normalizeParserLabel(text);
  const compact = text.replace(/\s/g, '');
  const digits = text.replace(/\D/g, '');
  const words = text.split(/\s+/).filter((word) => /\p{L}{2,}/u.test(word));
  const reasons = [];

  if (!text) reasons.push('candidato vazio');
  if (universalNameForbiddenLabels.has(normalized)) reasons.push('candidato e rotulo, nao nome');
  if (digits.length >= 5 && digits.length >= compact.length * 0.45) reasons.push('candidato parece CPF/CNPJ/documento ou numero');
  if (/[*\d]{2,}[.\-/\s][*\d]/.test(text)) reasons.push('candidato parece documento mascarado');
  if (/@|https?:|www\.|pix/i.test(text)) reasons.push('candidato parece chave Pix');
  if (looksLikeInstitutionOrBank(text)) reasons.push('candidato parece banco ou instituicao');
  if (!/\p{L}/u.test(text)) reasons.push('candidato nao contem letras');
  if (words.length < 2) reasons.push('candidato nao tem pelo menos duas palavras');
  return reasons;
}

function canUseNameFragment(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  const normalized = normalizeParserLabel(text);
  const compact = text.replace(/\s/g, '');
  const digits = text.replace(/\D/g, '');

  if (!text) return false;
  if (universalNameForbiddenLabels.has(normalized)) return false;
  if (digits.length >= 5 && digits.length >= compact.length * 0.45) return false;
  if (/[*\d]{2,}[.\-/\s][*\d]/.test(text)) return false;
  if (/@|https?:|www\.|pix/i.test(text)) return false;
  if (looksLikeInstitutionOrBank(text)) return false;
  return /\p{L}/u.test(text);
}

function addUniversalNameCandidate(candidates, rawValue, options) {
  const value = cleanUniversalNameFragment(rawValue);
  const rejectionReasons = getNameRejectionReasons(value);
  const rejected = options.role === 'receiver' || rejectionReasons.length > 0;
  candidates.push({
    raw: rawValue,
    value,
    index: options.index,
    line: options.line,
    section: options.section,
    role: options.role,
    score: rejected ? 0 : options.score,
    rejected,
    reasons: options.reasons,
    rejectionReasons: options.role === 'receiver' ? ['candidato esta em secao de recebedor/destino'] : rejectionReasons
  });
}

function collectNameBlock(lines, startIndex, initialRemainder = '') {
  const fragments = [];
  const rawLines = [];
  const limit = Math.min(lines.length, startIndex + 8);

  if (initialRemainder) {
    const cleanedRemainder = cleanUniversalNameFragment(initialRemainder);
    if (canUseNameFragment(cleanedRemainder)) {
      fragments.push(cleanedRemainder);
      rawLines.push(initialRemainder);
    }
  }

  for (let index = startIndex + 1; index < limit; index += 1) {
    const line = lines[index];
    if (!line) break;
    if (isParserStopLine(line)) break;
    if (line.normalized === 'nome') continue;

    const fragment = cleanUniversalNameFragment(line.raw);
    if (!canUseNameFragment(fragment)) break;
    fragments.push(fragment);
    rawLines.push(line.raw);
  }

  if (!fragments.length) return null;
  return {
    raw: rawLines.join(' '),
    value: fragments.join(' ').replace(/\s+/g, ' ').trim()
  };
}

function buildUniversalNameCandidates(lines, sections) {
  const candidates = [];

  for (const section of sections) {
    const block = collectNameBlock(lines, section.position, section.remainder);
    if (!block) continue;
    addUniversalNameCandidate(candidates, block.raw, {
      index: section.lineIndex,
      line: block.raw,
      section: section.alias,
      role: section.role,
      score: section.role === 'payer' ? (section.alias === 'de' ? 90 : 110) : 0,
      reasons: [`candidato encontrado na secao ${section.alias}`]
    });
  }

  const hasPayerSection = sections.some((section) => section.role === 'payer');
  const hasReceiverSection = sections.some((section) => section.role === 'receiver');
  if (!hasPayerSection && !hasReceiverSection) {
    for (const line of lines) {
      if (line.normalized !== 'nome') continue;
      const block = collectNameBlock(lines, line.position);
      if (!block) continue;
      addUniversalNameCandidate(candidates, block.raw, {
        index: line.index,
        line: block.raw,
        section: 'nome sem secao explicita',
        role: 'neutral',
        score: 55,
        reasons: ['candidato encontrado em bloco Nome sem secao explicita']
      });
      break;
    }
  }

  return candidates;
}

function chooseUniversalBuyer(candidates, sections) {
  const payerCandidate =
    candidates
      .filter((candidate) => !candidate.rejected && candidate.role === 'payer')
      .sort((a, b) => b.score - a.score || a.index - b.index)[0] || null;
  if (payerCandidate) {
    return {
      selected: payerCandidate,
      reason: `comprador escolhido a partir da secao ${payerCandidate.section}`
    };
  }

  const hasRoleSection = sections.some((section) => section.role === 'payer' || section.role === 'receiver');
  const neutralCandidate =
    !hasRoleSection
      ? candidates
          .filter((candidate) => !candidate.rejected && candidate.role === 'neutral')
          .sort((a, b) => b.score - a.score || a.index - b.index)[0] || null
      : null;
  if (neutralCandidate) {
    return {
      selected: neutralCandidate,
      reason: 'comprador escolhido em bloco Nome sem secao explicita'
    };
  }

  return {
    selected: null,
    reason: 'nenhum candidato seguro em secao de pagador/origem'
  };
}

function contextHasAnyLabel(context, labels) {
  const normalized = normalizeText(context);
  return labels.some((label) => {
    const normalizedLabel = normalizeText(label);
    if (['id', 'sac'].includes(normalizedLabel)) {
      return new RegExp(`\\b${normalizedLabel}\\b`).test(normalized);
    }
    return normalized.includes(normalizedLabel);
  });
}

function parseMoneyValue(value) {
  return parseBrazilianCurrency(value);
}

function buildUniversalValueCandidates(text, lines) {
  const valueText = String(text || '');
  const lineStarts = findLineStartIndexes(valueText);
  const moneyPattern = /(?:R\$|RS)\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/gi;
  const candidates = [];
  let match;

  while ((match = moneyPattern.exec(valueText)) !== null) {
    const raw = match[0];
    const amount = match[1];
    const value = parseMoneyValue(amount);
    const lineInfo = getLineForIndex(lineStarts, match.index);
    const lineIndex = lineInfo.index;
    const line = lines.find((item) => item.index === lineIndex) || { raw: lineInfo.line, normalized: normalizeParserLabel(lineInfo.line), index: lineIndex };
    const previousContext = lines
      .filter((item) => item.index >= lineIndex - 2 && item.index <= lineIndex)
      .map((item) => item.raw)
      .join('\n');
    const nearbyContext = lines
      .filter((item) => item.index >= lineIndex - 2 && item.index <= lineIndex + 1)
      .map((item) => item.raw)
      .join('\n');
    const rejectedByContext = contextHasAnyLabel(previousContext, universalRejectedValueLabels);
    const hasMainContext = contextHasAnyLabel(nearbyContext, universalValueLabels);
    const lineOnlyMoney = normalizeText(line.raw)
      .replace(normalizeText(raw), '')
      .replace(/[^\w]/g, '')
      .trim() === '';
    const reasons = [];
    const rejectionReasons = [];
    let score = 0;

    if (match.index < 500) {
      score += 25;
      reasons.push('valor aparece no topo do comprovante');
    } else if (match.index < 1800) {
      score += 10;
      reasons.push('valor aparece na primeira parte do comprovante');
    }
    if (contextHasAnyLabel(line.raw, universalValueLabels)) {
      score += 55;
      reasons.push('linha contem rotulo de valor principal');
    }
    if (hasMainContext && !rejectedByContext) {
      score += 35;
      reasons.push('linhas proximas contem rotulo de valor principal');
    }
    if (lineOnlyMoney && match.index < 800) {
      score += 20;
      reasons.push('valor monetario isolado no topo');
    }
    if (candidates.length === 0 && match.index < 800) {
      score += 10;
      reasons.push('primeiro valor monetario encontrado no topo');
    }
    if (value <= 0) rejectionReasons.push('valor invalido ou zerado');
    if (rejectedByContext) {
      score = 0;
      rejectionReasons.push('contexto sensivel: CPF/CNPJ/ID/autenticacao/documento/dados bancarios/rodape');
    }

    candidates.push({
      raw,
      value,
      index: match.index,
      lineIndex,
      line: line.raw,
      score: Number(score.toFixed(2)),
      mainContext: hasMainContext,
      rejected: rejectionReasons.length > 0,
      reasons,
      rejectionReasons
    });
  }

  if (candidates.length === 1 && !candidates[0].rejected) {
    candidates[0].score += 15;
    candidates[0].reasons.push('unico valor monetario explicito encontrado');
  }

  return candidates;
}

function chooseUniversalValue(candidates) {
  const validCandidates = candidates.filter((candidate) => !candidate.rejected && candidate.value > 0);
  const sorted = validCandidates.sort((a, b) => b.score - a.score || a.index - b.index);
  const selected = sorted[0] || null;

  if (!selected) {
    return {
      selected: null,
      reason: candidates.length
        ? 'todos os candidatos de valor foram rejeitados por contexto ou valor invalido'
        : 'nenhum valor explicito com R$ ou RS foi encontrado'
    };
  }

  const runnerUp = sorted[1] || null;
  const ambiguous =
    runnerUp &&
    selected.score - runnerUp.score < 20 &&
    (!selected.mainContext || !runnerUp.mainContext || Math.abs(selected.index - runnerUp.index) > 250);

  if (selected.score < 60) {
    return {
      selected: null,
      reason: `valor rejeitado por baixa confianca (${selected.score})`
    };
  }

  if (ambiguous) {
    return {
      selected: null,
      reason: `valor rejeitado por ambiguidade entre candidatos (${selected.raw} e ${runnerUp.raw})`
    };
  }

  return {
    selected,
    reason: `valor escolhido por contexto principal e pontuacao (${selected.score})`
  };
}

function logUniversalComprovanteParser(text, parsed) {
  if (process.env.NODE_ENV === 'production') return;
  console.info('[comprovantes/analisar] texto OCR bruto:', text);
  console.info('[comprovantes/analisar] secoes detectadas:', parsed.sections);
  console.info(
    '[comprovantes/analisar] candidatos de nome:',
    parsed.nameCandidates.map((candidate) => ({
      raw: candidate.raw,
      value: candidate.value,
      index: candidate.index,
      section: candidate.section,
      role: candidate.role,
      score: candidate.score,
      rejected: candidate.rejected,
      reasons: candidate.reasons,
      rejectionReasons: candidate.rejectionReasons
    }))
  );
  console.info(
    '[comprovantes/analisar] candidatos de valor:',
    parsed.valueCandidates.map((candidate) => ({
      raw: candidate.raw,
      value: candidate.value,
      index: candidate.index,
      line: candidate.line,
      score: candidate.score,
      rejected: candidate.rejected,
      reasons: candidate.reasons,
      rejectionReasons: candidate.rejectionReasons
    }))
  );
  console.info('[comprovantes/analisar] comprador escolhido:', parsed.buyerChoice.selected || null);
  console.info('[comprovantes/analisar] motivo comprador:', parsed.buyerChoice.reason);
  console.info('[comprovantes/analisar] valor escolhido:', parsed.valueChoice.selected || null);
  console.info('[comprovantes/analisar] motivo valor:', parsed.valueChoice.reason);
}

function parseComprovanteOcrText(text) {
  const lines = createParserLines(text);
  const sections = lines
    .map((line) => detectParserSection(line))
    .filter(Boolean);
  const nameCandidates = buildUniversalNameCandidates(lines, sections);
  const buyerChoice = chooseUniversalBuyer(nameCandidates, sections);
  const valueCandidates = buildUniversalValueCandidates(text, lines);
  const valueChoice = chooseUniversalValue(valueCandidates);
  const avisos = [];

  if (!buyerChoice.selected) avisos.push('Não foi possível identificar o comprador com segurança.');
  if (!valueChoice.selected) avisos.push('Não foi possível identificar o valor com segurança.');

  const parsed = {
    lines,
    sections,
    nameCandidates,
    valueCandidates,
    buyerChoice,
    valueChoice,
    buyerAnalysis: {
      name: buyerChoice.selected?.value || null,
      aviso: buyerChoice.selected ? null : 'Não foi possível identificar o comprador com segurança.',
      candidates: nameCandidates,
      selected: buyerChoice.selected
    },
    valorAnalysis: {
      value: valueChoice.selected?.value || null,
      avisos: valueChoice.selected ? [] : ['Não foi possível identificar o valor com segurança.'],
      confidence: valueChoice.selected ? Math.min(1, valueChoice.selected.score / 100) : 0,
      candidates: valueCandidates,
      selected: valueChoice.selected || null
    },
    avisos
  };

  logUniversalComprovanteParser(text, parsed);
  return parsed;
}

const personNameForbiddenLabels = new Set([
  'nome',
  'cpf',
  'cnpj',
  'instituicao',
  'agencia',
  'conta',
  'chave pix',
  'destino',
  'origem',
  'pagador',
  'recebedor',
  'beneficiario',
  'favorecido'
]);

function isPersonNameLabel(value) {
  const normalized = normalizeText(value).replace(/[:\-]/g, '').trim();
  return personNameForbiddenLabels.has(normalized);
}

function isInstitutionLikeName(value) {
  const normalized = normalizeText(value);
  return /\b(banco|brasil|bb|caixa|itau|bradesco|santander|sicredi|sicoob|nubank|mercado pago|instituicao)\b/.test(
    normalized
  );
}

function isDocumentOrNumericValue(value) {
  const text = String(value || '').trim();
  const digits = text.replace(/\D/g, '');
  if (!text) return true;
  if (digits.length >= 5 && digits.length >= text.replace(/\s/g, '').length * 0.45) return true;
  if (/[*\d]{2,}[.\-\s/][*\d]/.test(text)) return true;
  return false;
}

function isValidPersonName(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (!text) return false;
  if (isPersonNameLabel(text)) return false;
  if (isDocumentOrNumericValue(text)) return false;
  if (isInstitutionLikeName(text)) return false;
  if (!/[A-Za-zÀ-ÿ]/.test(text)) return false;

  const words = text.split(/\s+/).filter((word) => /[A-Za-zÀ-ÿ]{2,}/.test(word));
  if (words.length < 2) return false;
  return true;
}

function cleanPersonNameCandidate(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .replace(/\s+CPF\b.*$/i, '')
    .replace(/\s+CNPJ\b.*$/i, '')
    .replace(/\s+Institui[cç][aã]o\b.*$/i, '')
    .replace(/\s+Ag[êe]ncia\b.*$/i, '')
    .replace(/\s+Conta\b.*$/i, '')
    .replace(/\s+Chave Pix\b.*$/i, '')
    .replace(/\s+ID\b.*$/i, '')
    .replace(/\s+Identificador\b.*$/i, '')
    .replace(/\s+Transa[cç][aã]o\b.*$/i, '')
    .replace(/\s+Data\b.*$/i, '')
    .trim();
}

function getNextValidPersonName(lines, startIndex, stopLabels = []) {
  for (let index = startIndex; index < lines.length; index += 1) {
    const line = lines[index];
    const normalized = normalizeText(line).replace(/[:\-]/g, '').trim();
    if (stopLabels.includes(normalized)) return null;
    if (isPersonNameLabel(line)) continue;
    if (isValidPersonName(line)) return line.replace(/\s+/g, ' ').trim();
  }

  return null;
}

function extractPersonNameFromSection(section) {
  let candidate = String(section || '').replace(/\s+/g, ' ').trim();
  candidate = candidate.replace(/^(?:Nome|Pagador|Quem pagou|Remetente|Origem)\b\s*[:\-]?\s*/i, '').trim();
  candidate = cleanPersonNameCandidate(candidate);
  if (isValidPersonName(candidate)) return candidate;

  const words = candidate.split(/\s+/);
  for (let start = 0; start < words.length; start += 1) {
    for (let end = words.length; end > start + 1; end -= 1) {
      const slice = cleanPersonNameCandidate(words.slice(start, end).join(' '));
      if (isValidPersonName(slice)) return slice;
    }
  }

  return null;
}

function extractBuyerNameFromFlattenedText(text) {
  const flattened = String(text || '').replace(/\s+/g, ' ').trim();
  const originMatch = flattened.match(
    /\bOrigem\b\s+(.*?)(?=\s+\b(?:Destino|Recebedor|Benefici[aá]rio|Favorecido|CPF|CNPJ|Institui[cç][aã]o|Ag[êe]ncia|Agencia|Conta|Chave Pix|ID|Identificador|Transa[cç][aã]o|Transacao|Data)\b|$)/i
  );
  if (originMatch) {
    const fromOrigin = extractPersonNameFromSection(originMatch[1]);
    if (fromOrigin) return fromOrigin;
  }

  const payerMatch = flattened.match(
    /\b(?:Pagador|Quem pagou|Remetente)\b\s*[:\-]?\s+(.*?)(?=\s+\b(?:Destino|Recebedor|Benefici[aá]rio|Favorecido|CPF|CNPJ|Institui[cç][aã]o|Ag[êe]ncia|Agencia|Conta|Chave Pix|ID|Identificador|Transa[cç][aã]o|Transacao|Data)\b|$)/i
  );
  if (payerMatch) {
    const fromPayer = extractPersonNameFromSection(payerMatch[1]);
    if (fromPayer) return fromPayer;
  }

  return null;
}

const buyerSectionLabelsStrict = ['dados do pagador', 'dados de origem', 'quem pagou', 'enviado por', 'pagador', 'origem', 'remetente', 'de'];
const receiverSectionLabelsStrict = ['dados do recebedor', 'dados de destino', 'recebedor', 'destino', 'beneficiario', 'para', 'favorecido'];
const personStopLabelsStrict = [
  ...buyerSectionLabelsStrict,
  ...receiverSectionLabelsStrict,
  'cpf',
  'cnpj',
  'instituicao',
  'agencia',
  'conta',
  'chave pix',
  'id',
  'identificador',
  'transacao',
  'autenticacao',
  'documento',
  'data',
  'valor',
  'informacoes adicionais'
];

function normalizeStrictPersonLabel(value) {
  return normalizeText(value).replace(/[:\-]/g, ' ').replace(/\s+/g, ' ').trim();
}

function matchLeadingStrictPersonLabel(line, labels) {
  const normalized = normalizeStrictPersonLabel(line);
  const sortedLabels = [...labels].sort((a, b) => b.length - a.length);
  for (const label of sortedLabels) {
    const normalizedLabel = normalizeText(label);
    if (
      normalized === normalizedLabel ||
      normalized.startsWith(`${normalizedLabel} `) ||
      normalized.startsWith(`${normalizedLabel}:`) ||
      normalized.startsWith(`${normalizedLabel} -`)
    ) {
      const wordCount = normalizedLabel.split(/\s+/).length;
      const remainder = String(line || '')
        .trim()
        .replace(new RegExp(`^(?:\\S+\\s+){${wordCount - 1}}\\S+\\s*[:\\-]?\\s*`, 'i'), '')
        .trim();
      return { label: normalizedLabel, remainder };
    }
  }
  return null;
}

function getStrictPersonSectionType(line) {
  const buyer = matchLeadingStrictPersonLabel(line, buyerSectionLabelsStrict);
  if (buyer) return { type: 'buyer', ...buyer };
  const receiver = matchLeadingStrictPersonLabel(line, receiverSectionLabelsStrict);
  if (receiver) return { type: 'receiver', ...receiver };
  return null;
}

function getStrictPersonRejectionReasons(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  const reasons = [];
  const normalized = normalizeStrictPersonLabel(text);
  const digits = text.replace(/\D/g, '');
  const compact = text.replace(/\s/g, '');
  const words = text.split(/\s+/).filter((word) => /\p{L}{2,}/u.test(word));

  if (!text) reasons.push('candidato vazio');
  if (personNameForbiddenLabels.has(normalized)) reasons.push('candidato e rotulo, nao nome');
  if (digits.length >= 5 && digits.length >= compact.length * 0.45) reasons.push('candidato parece documento ou numero');
  if (/[*\d]{2,}[.\-\s/][*\d]/.test(text)) reasons.push('candidato parece CPF/CNPJ mascarado');
  if (/@|https?:|www\.|pix/i.test(text)) reasons.push('candidato parece chave Pix');
  if (/\b(banco|brasil|bb|caixa|itau|bradesco|santander|sicredi|sicoob|nubank|mercado pago|picpay|instituicao|hospital)\b/.test(normalized)) {
    reasons.push('candidato parece banco ou instituicao');
  }
  if (!/\p{L}/u.test(text)) reasons.push('candidato nao contem letras');
  if (words.length < 2) reasons.push('candidato nao tem pelo menos duas palavras');
  return reasons;
}

function cleanStrictPersonCandidate(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .replace(/^(?:[\d*.\/-]+\s+)+(?=\p{L})/u, '')
    .replace(/\s+CPF\b.*$/i, '')
    .replace(/\s+CNPJ\b.*$/i, '')
    .replace(/\s+Institui[cç][aã]o\b.*$/i, '')
    .replace(/\s+Ag[êe]ncia\b.*$/i, '')
    .replace(/\s+Conta\b.*$/i, '')
    .replace(/\s+Chave Pix\b.*$/i, '')
    .replace(/\s+ID\b.*$/i, '')
    .replace(/\s+Identificador\b.*$/i, '')
    .replace(/\s+Transa[cç][aã]o\b.*$/i, '')
    .replace(/\s+Autentica[cç][aã]o\b.*$/i, '')
    .replace(/\s+Documento\b.*$/i, '')
    .replace(/\s+Data\b.*$/i, '')
    .trim();
}

function isStrictPersonStopLine(line) {
  const normalized = normalizeStrictPersonLabel(line);
  if (normalized === 'nome') return false;
  return Boolean(getStrictPersonSectionType(line)) || personStopLabelsStrict.includes(normalized);
}

function canUseStrictPersonNameFragment(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  const normalized = normalizeStrictPersonLabel(text);
  const digits = text.replace(/\D/g, '');
  const compact = text.replace(/\s/g, '');
  if (!text) return false;
  if (personNameForbiddenLabels.has(normalized)) return false;
  if (digits.length >= 5 && digits.length >= compact.length * 0.45) return false;
  if (/[*\d]{2,}[.\-\s/][*\d]/.test(text)) return false;
  if (/@|https?:|www\.|pix/i.test(text)) return false;
  if (/\b(banco|brasil|bb|caixa|itau|bradesco|santander|sicredi|sicoob|nubank|mercado pago|picpay|instituicao|hospital)\b/.test(normalized)) {
    return false;
  }
  return /\p{L}/u.test(text);
}

function buildStrictPersonNameFromLines(lines, startIndex) {
  const fragments = [];
  const rawLines = [];
  const limit = Math.min(lines.length, startIndex + 6);

  for (let index = startIndex; index < limit; index += 1) {
    const line = lines[index];
    const normalized = normalizeStrictPersonLabel(line);
    if (isStrictPersonStopLine(line)) break;
    if (normalized === 'nome') continue;

    const fragment = cleanStrictPersonCandidate(line);
    if (!canUseStrictPersonNameFragment(fragment)) break;

    fragments.push(fragment);
    rawLines.push(line);
  }

  if (!fragments.length) return null;

  return {
    raw: rawLines.join(' '),
    value: fragments.join(' ').replace(/\s+/g, ' ').trim()
  };
}

function addStrictPersonCandidate(candidates, rawValue, options) {
  const value = cleanStrictPersonCandidate(rawValue);
  const rejectionReasons = getStrictPersonRejectionReasons(value);
  const rejected = options.sectionType === 'receiver' || rejectionReasons.length > 0;
  candidates.push({
    raw: rawValue,
    value,
    line: options.line,
    index: options.index,
    section: options.sectionLabel,
    sectionType: options.sectionType,
    score: rejected ? 0 : options.score,
    rejected,
    reasons: options.reasons,
    rejectionReasons: options.sectionType === 'receiver' ? ['candidato esta em secao de recebedor/destino'] : rejectionReasons
  });
}

function scanStrictPersonSection(lines, startIndex, sectionInfo, candidates) {
  const limit = Math.min(lines.length, startIndex + 9);
  if (sectionInfo.remainder) {
    addStrictPersonCandidate(candidates, sectionInfo.remainder, {
      line: lines[startIndex],
      index: startIndex,
      sectionLabel: sectionInfo.label,
      sectionType: sectionInfo.type,
      score: sectionInfo.label === 'de' ? 90 : 105,
      reasons: [`candidato inline em secao ${sectionInfo.label}`]
    });
  }

  for (let index = startIndex + 1; index < limit; index += 1) {
    const line = lines[index];
    const normalized = normalizeStrictPersonLabel(line);
    if (isStrictPersonStopLine(line)) break;
    if (personNameForbiddenLabels.has(normalized)) continue;
    if (!/\p{L}/u.test(line)) continue;
    const composedName = buildStrictPersonNameFromLines(lines, index);
    const rawValue = composedName?.raw || line;
    const rawLine = composedName?.raw || line;

    addStrictPersonCandidate(candidates, rawValue, {
      line: rawLine,
      index,
      sectionLabel: sectionInfo.label,
      sectionType: sectionInfo.type,
      score: sectionInfo.label === 'de' ? 90 : 100,
      reasons: composedName
        ? [`candidato composto encontrado apos secao ${sectionInfo.label}`]
        : [`candidato encontrado apos secao ${sectionInfo.label}`]
    });

    const lastCandidate = candidates[candidates.length - 1];
    if (!lastCandidate.rejected) break;
  }
}

function logStrictBuyerNameAnalysis(text, candidates, selected, reason) {
  if (process.env.NODE_ENV === 'production') return;
  console.info('[comprovantes/analisar] texto bruto extraido para nomes:', text);
  console.info(
    '[comprovantes/analisar] candidatos de nome:',
    candidates.map((candidate) => ({
      raw: candidate.raw,
      value: candidate.value,
      index: candidate.index,
      line: candidate.line,
      section: candidate.section,
      sectionType: candidate.sectionType,
      score: candidate.score,
      rejected: candidate.rejected,
      reasons: candidate.reasons,
      rejectionReasons: candidate.rejectionReasons
    }))
  );
  console.info('[comprovantes/analisar] comprador escolhido:', selected || null);
  console.info('[comprovantes/analisar] motivo comprador:', reason);
}

function extractBuyerNameStrict(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const candidates = [];

  for (let index = 0; index < lines.length; index += 1) {
    const sectionInfo = getStrictPersonSectionType(lines[index]);
    if (sectionInfo) {
      scanStrictPersonSection(lines, index, sectionInfo, candidates);
    }
  }

  const selected =
    candidates
      .filter((candidate) => !candidate.rejected && candidate.sectionType === 'buyer')
      .sort((a, b) => b.score - a.score || a.index - b.index)[0] || null;

  if (selected) {
    logStrictBuyerNameAnalysis(text, candidates, selected, `comprador escolhido a partir da secao ${selected.section}`);
    return { name: selected.value, aviso: null };
  }

  logStrictBuyerNameAnalysis(text, candidates, null, 'nenhum candidato seguro em secao de pagador/origem');
  return {
    name: null,
    aviso: 'Não foi possível identificar o comprador com segurança.'
  };
}

function extractBuyerName(text) {
  return parseComprovanteOcrText(text).buyerAnalysis;
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (let index = 0; index < lines.length; index += 1) {
    const normalized = normalizeText(lines[index]).replace(/[:\-]/g, '').trim();
    if (normalized === 'origem') {
      const fromOrigin = getNextValidPersonName(lines, index + 1, ['destino']);
      if (fromOrigin) return { name: fromOrigin, aviso: null };
    }
  }

  const flattenedBuyer = extractBuyerNameFromFlattenedText(text);
  if (flattenedBuyer) return { name: flattenedBuyer, aviso: null };

  for (let index = 0; index < lines.length; index += 1) {
    const normalized = normalizeText(lines[index]);
    if (normalized.includes('pagador') || normalized.includes('quem pagou') || normalized.includes('remetente')) {
      const inline = lines[index].split(/[:\-]/).slice(1).join('-').trim();
      if (isValidPersonName(inline)) return { name: inline.replace(/\s+/g, ' ').trim(), aviso: null };
      const nearby = getNextValidPersonName(lines, index + 1, ['destino', 'recebedor', 'beneficiario']);
      if (nearby) return { name: nearby, aviso: null };
    }
  }

  return {
    name: null,
    aviso: 'Não foi possível identificar o comprador com segurança.'
  };
}

function extractTransactionId(text) {
  const value = String(text || '');
  const direct = value.match(
    /(?:endToEndId|E2E|ID da transa[cç][aã]o|autentica[cç][aã]o|identificador)\s*[:\-]?\s*([A-Za-z0-9_.-]{8,})/i
  );
  if (direct) return direct[1];

  const loose = value.match(/\b(E[0-9A-Z]{20,}|[A-F0-9]{20,})\b/i);
  return loose?.[1] || null;
}

function analyzeComprovanteText(text, valorUnitario) {
  const normalized = normalizeText(text);
  const avisos = [];
  const parsedComprovante = parseComprovanteOcrText(text);
  const valorAnalysis = parsedComprovante.valorAnalysis;
  const valor = valorAnalysis.value;
  avisos.push(...valorAnalysis.avisos);
  const data = extractSuggestedDate(text);
  const formaPagamento =
    /\bpix\b|transferencia|comprovante de pagamento|endtoendid|e2e|id da transacao|autenticacao/.test(normalized)
      ? 'pix'
      : null;
  const statusPagamento = formaPagamento || valor ? 'pago' : null;
  const buyerAnalysis = parsedComprovante.buyerAnalysis;
  const pagador = buyerAnalysis.name;
  if (buyerAnalysis.aviso) avisos.push(buyerAnalysis.aviso);
  const recebedor = extractValueNearLabels(text, ['recebedor', 'favorecido', 'beneficiario', 'destino']);
  const idTransacao = extractTransactionId(text);

  let quantidadeSugerida = null;
  if (valor) {
    const valorCents = moneyToCents(valor);
    if (valorCents > 0 && valorCents % DEFAULT_INGRESSO_VALOR_UNITARIO_CENTS === 0) {
      quantidadeSugerida = valorCents / DEFAULT_INGRESSO_VALOR_UNITARIO_CENTS;
    } else {
      avisos.push('Valor identificado nao e multiplo exato de R$ 70,00; quantidade nao sugerida.');
    }
  }

  let confianca = 0;
  if (valor) confianca += Math.min(0.35, valorAnalysis.confidence * 0.35);
  if (data) confianca += 0.2;
  if (formaPagamento) confianca += 0.15;
  if (pagador) confianca += 0.15;
  if (recebedor) confianca += 0.1;
  if (idTransacao) confianca += 0.15;

  return {
    valor_sugerido: valor,
    data_sugerida: data,
    forma_pagamento_sugerida: formaPagamento,
    status_pagamento_sugerido: statusPagamento,
    pagador_sugerido: pagador,
    recebedor_sugerido: recebedor,
    id_transacao_sugerido: idTransacao,
    valor_unitario_sugerido: quantidadeSugerida ? DEFAULT_INGRESSO_VALOR_UNITARIO : null,
    quantidade_ingressos_sugerida: quantidadeSugerida,
    avisos,
    confianca: Number(Math.min(confianca, 1).toFixed(2))
  };
}

async function extractTextFromPdf(filePath) {
  const buffer = fs.readFileSync(filePath);
  try {
    const pdfParse = require('pdf-parse');
    const parsed = await pdfParse(buffer);
    if (parsed.text?.trim()) return { text: parsed.text, warnings: [] };
  } catch (err) {
    const printable = buffer
      .toString('latin1')
      .replace(/[^\x20-\x7EÀ-ÿ\r\n]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (printable) {
      return {
        text: printable,
        warnings: ['Leitura direta do PDF falhou; foi usada uma extracao experimental de texto bruto.']
      };
    }
    return {
      text: '',
      warnings: [`Nao foi possivel ler o PDF automaticamente: ${err.message}`]
    };
  }

  return {
    text: '',
    warnings: ['PDF sem texto selecionavel detectado. A leitura automatica pode nao funcionar em PDF escaneado.']
  };
}

async function extractTextFromImage(filePath) {
  return new Promise((resolve) => {
    const workerPath = path.join(__dirname, 'ocr-worker.cjs');
    const child = spawn(process.execPath, [workerPath, filePath], {
      cwd: path.dirname(__dirname),
      windowsHide: true
    });
    let output = '';
    let errorOutput = '';
    const timeout = setTimeout(() => {
      child.kill();
    }, 45000);

    child.stdout.on('data', (data) => {
      output += data.toString();
    });
    child.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });
    child.on('close', (code) => {
      clearTimeout(timeout);
      if (code !== 0) {
        resolve({
          text: '',
          warnings: [`Nao foi possivel concluir o OCR local da imagem: ${errorOutput || 'falha no OCR'}`]
        });
        return;
      }

      try {
        const parsed = JSON.parse(output || '{}');
        resolve({ text: parsed.text || '', warnings: [] });
      } catch (err) {
        resolve({
          text: '',
          warnings: [`Nao foi possivel interpretar o resultado do OCR: ${err.message}`]
        });
      }
    });
    child.on('error', (err) => {
      clearTimeout(timeout);
      resolve({
        text: '',
        warnings: [`Nao foi possivel iniciar o OCR local da imagem: ${err.message}`]
      });
    });
  });
}

async function extractTextFromComprovante(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.pdf') return extractTextFromPdf(filePath);
  if (['.jpg', '.jpeg', '.png'].includes(ext)) return extractTextFromImage(filePath);
  return { text: '', warnings: ['Tipo de arquivo nao suportado para leitura automatica.'] };
}

function getReportData() {
  const dashboard = getDashboardData();

  return {
    resumo: dashboard.resumo,
    comprovantesFinanceiro: getComprovantesFinanceiroData(),
    receitasPorCategoria: groupByCategoria('receita'),
    despesasPorCategoria: groupByCategoria('despesa'),
    doacoesRecebidas: db
      .prepare(
        "SELECT codigo, doador, item, quantidade, unidade, valor_estimado, status_recebimento, destino, resultado_final FROM doacoes WHERE status_recebimento = 'recebido' ORDER BY item"
      )
      .all(),
    pendencias: dashboard.pendencias
  };
}

function escapeCsv(value) {
  if (value === undefined || value === null) return '';
  const text = String(value);
  if (/[;\n\r"]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function toCsv(rows, columns) {
  const header = columns.join(';');
  const body = rows.map((row) => columns.map((column) => escapeCsv(row[column])).join(';'));
  return [header, ...body].join('\n');
}

function sendCsv(res, filename, csv) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(`\uFEFF${csv}`);
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, app: 'Controle Beneficente', database: dbPath });
});

app.get('/api/dashboard', (req, res) => {
  res.json(getDashboardData());
});

app.get('/api/report', (req, res) => {
  res.json(getReportData());
});

app.get('/api/report/export/json', (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="relatorio-final.json"');
  res.json(getReportData());
});

app.get('/api/report/export/csv', (req, res) => {
  const report = getReportData();
  const rows = [
    { grupo: 'Financeiro oficial', indicador: 'Receita confirmada no livro-caixa', valor: report.resumo.receitaConfirmadaFinanceiro },
    { grupo: 'Financeiro oficial', indicador: 'Despesa confirmada no livro-caixa', valor: report.resumo.despesaConfirmadaFinanceiro },
    { grupo: 'Financeiro oficial', indicador: 'Lucro liquido oficial', valor: report.resumo.lucroLiquidoFinanceiro },
    { grupo: 'Financeiro oficial', indicador: 'Receitas pendentes no financeiro', valor: report.resumo.valoresPendentesReceberFinanceiro },
    { grupo: 'Financeiro oficial', indicador: 'Despesas pendentes no financeiro', valor: report.resumo.valoresPendentesPagarFinanceiro },
    { grupo: 'Comprovantes financeiros', indicador: 'Lancamentos financeiros com comprovante', valor: report.comprovantesFinanceiro.lancamentosComComprovante },
    { grupo: 'Comprovantes financeiros', indicador: 'Lancamentos financeiros sem comprovante', valor: report.comprovantesFinanceiro.lancamentosSemComprovante },
    { grupo: 'Comprovantes financeiros', indicador: 'Despesas confirmadas sem comprovante', valor: report.comprovantesFinanceiro.despesasConfirmadasSemComprovante },
    { grupo: 'Comprovantes financeiros', indicador: 'Receitas confirmadas sem comprovante', valor: report.comprovantesFinanceiro.receitasConfirmadasSemComprovante },
    { grupo: 'Operacional', indicador: 'Ingressos pagos', valor: report.resumo.totalIngressosVendidos },
    { grupo: 'Operacional', indicador: 'Valor operacional de ingressos', valor: report.resumo.totalArrecadadoIngressosOperacional },
    { grupo: 'Operacional', indicador: 'Total operacional fichas/bar', valor: report.resumo.totalVendidoFichasBarOperacional },
    { grupo: 'Operacional', indicador: 'Total operacional leilao', valor: report.resumo.totalArrecadadoLeilaoOperacional },
    { grupo: 'Operacional', indicador: 'Pendencias operacionais a receber', valor: report.resumo.valoresPendentesReceberOperacional },
    ...report.receitasPorCategoria.map((item) => ({
      grupo: 'Receitas por categoria',
      indicador: item.categoria,
      valor: item.total
    })),
    ...report.despesasPorCategoria.map((item) => ({
      grupo: 'Despesas por categoria',
      indicador: item.categoria,
      valor: item.total
    }))
  ];

  sendCsv(res, 'relatorio-final.csv', toCsv(rows, ['grupo', 'indicador', 'valor']));
});

app.get('/api/export/:table', (req, res) => {
  const { table } = req.params;
  if (!TABLES[table]) {
    res.status(404).json({ error: 'Tabela nao encontrada.' });
    return;
  }

  const columns = ['id', ...TABLES[table], 'created_at'];
  const rows = db.prepare(`SELECT ${columns.join(', ')} FROM ${table} ORDER BY id`).all();
  sendCsv(res, `${table}.csv`, toCsv(rows, columns));
});

async function analyzeComprovanteFile(filePath, valorUnitario) {
  const extraction = await extractTextFromComprovante(filePath);
  const analysis = analyzeComprovanteText(extraction.text, valorUnitario);
  return {
    texto_extraido: extraction.text,
    ...analysis,
    avisos: [...extraction.warnings, ...analysis.avisos]
  };
}

function isMultipartRequest(req) {
  return String(req.headers['content-type'] || '').includes('multipart/form-data');
}

app.post('/api/comprovantes/analisar', (req, res, next) => {
  if (isMultipartRequest(req)) {
    analiseComprovanteUpload.single('comprovante')(req, res, async (err) => {
      if (err) {
        const message =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'O comprovante deve ter no maximo 8 MB.'
            : err.message || 'Nao foi possivel analisar o comprovante.';
        res.status(400).json({ error: message });
        return;
      }

      const { modulo, valor_unitario } = req.body || {};
      if (modulo && modulo !== 'compras-ingressos') {
        removeLocalFile(req.file?.path);
        res.status(400).json({ error: 'Modulo de comprovante nao suportado para analise.' });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'Envie um arquivo de comprovante para analise.' });
        return;
      }

      try {
        const result = await analyzeComprovanteFile(req.file.path, valor_unitario);
        res.json(result);
      } catch (analysisError) {
        next(analysisError);
      } finally {
        removeLocalFile(req.file.path);
      }
    });
    return;
  }

  (async () => {
    const { modulo, id, valor_unitario } = req.body || {};
    if (modulo !== 'compras-ingressos') {
      res.status(400).json({ error: 'Modulo de comprovante nao suportado para analise.' });
      return;
    }

    const compra = getCompraIngressoById(id);
    if (!compra) {
      res.status(404).json({ error: 'Compra de ingressos nao encontrada.' });
      return;
    }

    const comprovantePath = getComprovantePath(compra, comprovantesComprasIngressosDir);
    if (!comprovantePath || !fs.existsSync(comprovantePath)) {
      if (compra.comprovante_path) {
        db.prepare('UPDATE compras_ingressos SET comprovante_path = NULL WHERE id = ?').run(id);
      }
      res.status(404).json({ error: 'Comprovante nao encontrado para analise.' });
      return;
    }

    const result = await analyzeComprovanteFile(comprovantePath, valor_unitario ?? compra.valor_unitario);
    res.json(result);
  })().catch(next);
});

app.get('/api/compras-ingressos', (req, res) => {
  const rows = db
    .prepare(
      `SELECT
        c.*,
        COALESCE(p.pulseiras_geradas, 0) AS pulseiras_geradas,
        COALESCE(p.participantes_nomeados, 0) AS participantes_nomeados,
        COALESCE(p.pessoas_entraram, 0) AS pessoas_entraram
       FROM compras_ingressos c
       LEFT JOIN (
        SELECT
          compra_id,
          COUNT(*) AS pulseiras_geradas,
          SUM(CASE WHEN nome_participante IS NOT NULL AND nome_participante != '' THEN 1 ELSE 0 END) AS participantes_nomeados,
          SUM(CASE WHEN entrou_evento = 'sim' THEN 1 ELSE 0 END) AS pessoas_entraram
        FROM pulseiras
        WHERE cancelado = 0
        GROUP BY compra_id
       ) p ON p.compra_id = c.id
       ORDER BY c.id DESC`
    )
    .all();
  res.json(rows);
});

app.get('/api/compras-ingressos/:id', (req, res) => {
  const compra = getCompraIngressoById(req.params.id);
  if (!compra) {
    res.status(404).json({ error: 'Compra de ingressos nao encontrada.' });
    return;
  }

  res.json(compra);
});

app.post('/api/compras-ingressos', (req, res) => {
  const payload = normalizeCompraPayload(req.body || {});
  const { errors, warnings } = validateCompra(payload);
  if (errors.length) {
    res.status(400).json({ error: `Revise a compra: ${errors.join(' ')}` });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO compras_ingressos (
        codigo_compra,
        comprador_nome,
        comprador_telefone,
        responsavel_venda,
        quantidade_ingressos,
        valor_unitario,
        valor_total,
        forma_pagamento,
        status_pagamento,
        comprovante_path,
        data_pagamento,
        id_transacao,
        observacao,
        cancelado
      )
      VALUES (
        @codigo_compra,
        @comprador_nome,
        @comprador_telefone,
        @responsavel_venda,
        @quantidade_ingressos,
        @valor_unitario,
        @valor_total,
        @forma_pagamento,
        @status_pagamento,
        @comprovante_path,
        @data_pagamento,
        @id_transacao,
        @observacao,
        @cancelado
      )`
    )
    .run(payload);

  if (!payload.codigo_compra) {
    db.prepare("UPDATE compras_ingressos SET codigo_compra = 'COMP-' || id WHERE id = ?").run(info.lastInsertRowid);
  }

  const sync = syncPagantePulseiras(info.lastInsertRowid);
  res.status(201).json({ ...getCompraIngressoById(info.lastInsertRowid), avisos: [...warnings, ...sync.warnings] });
});

app.put('/api/compras-ingressos/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM compras_ingressos WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Compra de ingressos nao encontrada.' });
    return;
  }

  const payload = normalizeCompraPayload(req.body || {}, existing);
  const { errors, warnings } = validateCompra(payload);
  if (errors.length) {
    res.status(400).json({ error: `Revise a compra: ${errors.join(' ')}` });
    return;
  }

  db.prepare(
    `UPDATE compras_ingressos
     SET
      codigo_compra = @codigo_compra,
      comprador_nome = @comprador_nome,
      comprador_telefone = @comprador_telefone,
      responsavel_venda = @responsavel_venda,
      quantidade_ingressos = @quantidade_ingressos,
      valor_unitario = @valor_unitario,
      valor_total = @valor_total,
      forma_pagamento = @forma_pagamento,
      status_pagamento = @status_pagamento,
      data_pagamento = @data_pagamento,
      id_transacao = @id_transacao,
      observacao = @observacao,
      cancelado = @cancelado
     WHERE id = @id`
  ).run({ ...payload, id: req.params.id });

  res.json({ ...getCompraIngressoById(req.params.id), avisos: warnings });
});

app.delete('/api/compras-ingressos/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM compras_ingressos WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Compra de ingressos nao encontrada.' });
    return;
  }

  db.transaction(() => {
    db.prepare("UPDATE compras_ingressos SET cancelado = 1, status_pagamento = 'cancelado' WHERE id = ?").run(req.params.id);
    db.prepare("UPDATE pulseiras SET cancelado = 1 WHERE compra_id = ? AND tipo_pulseira = 'pagante'").run(req.params.id);
  })();

  res.json({ ok: true, cancelled: true, record: getCompraIngressoById(req.params.id) });
});

app.get('/api/compras-ingressos/:id/pulseiras', (req, res) => {
  const compra = db.prepare('SELECT id FROM compras_ingressos WHERE id = ?').get(req.params.id);
  if (!compra) {
    res.status(404).json({ error: 'Compra de ingressos nao encontrada.' });
    return;
  }

  const rows = db
    .prepare(
      `SELECT
        p.*,
        c.codigo_compra,
        c.comprador_nome,
        c.status_pagamento AS compra_status_pagamento
       FROM pulseiras p
       LEFT JOIN compras_ingressos c ON c.id = p.compra_id
       WHERE p.compra_id = ?
       ORDER BY p.id`
    )
    .all(req.params.id);
  res.json(rows);
});

app.post('/api/compras-ingressos/:id/gerar-pulseiras', (req, res) => {
  const compra = db.prepare('SELECT id FROM compras_ingressos WHERE id = ?').get(req.params.id);
  if (!compra) {
    res.status(404).json({ error: 'Compra de ingressos nao encontrada.' });
    return;
  }

  const sync = syncPagantePulseiras(req.params.id);
  res.json({ ...getCompraIngressoById(req.params.id), sync });
});

app.get('/api/pulseiras', (req, res) => {
  const rows = db
    .prepare(
      `SELECT
        p.*,
        c.codigo_compra,
        c.comprador_nome,
        c.status_pagamento AS compra_status_pagamento
       FROM pulseiras p
       LEFT JOIN compras_ingressos c ON c.id = p.compra_id
       ORDER BY p.id DESC`
    )
    .all();
  res.json(rows);
});

app.get('/api/pulseiras/:id', (req, res) => {
  const pulseira = getPulseiraById(req.params.id);
  if (!pulseira) {
    res.status(404).json({ error: 'Pulseira nao encontrada.' });
    return;
  }

  res.json(pulseira);
});

app.post('/api/pulseiras', (req, res) => {
  const payload = normalizePulseiraPayload(req.body || {});
  const errors = validatePulseira(payload);
  if (errors.length) {
    res.status(400).json({ error: `Revise a pulseira: ${errors.join(' ')}` });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO pulseiras (
        compra_id,
        numero_pulseira,
        nome_participante,
        telefone_participante,
        tipo_pulseira,
        status_pulseira,
        entrou_evento,
        observacao,
        cancelado
      )
      VALUES (
        @compra_id,
        @numero_pulseira,
        @nome_participante,
        @telefone_participante,
        @tipo_pulseira,
        @status_pulseira,
        @entrou_evento,
        @observacao,
        @cancelado
      )`
    )
    .run(payload);

  res.status(201).json(getPulseiraById(info.lastInsertRowid));
});

app.put('/api/pulseiras/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM pulseiras WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Pulseira nao encontrada.' });
    return;
  }

  const payload = normalizePulseiraPayload(req.body || {}, existing);
  const errors = validatePulseira(payload);
  if (errors.length) {
    res.status(400).json({ error: `Revise a pulseira: ${errors.join(' ')}` });
    return;
  }

  db.prepare(
    `UPDATE pulseiras
     SET
      compra_id = @compra_id,
      numero_pulseira = @numero_pulseira,
      nome_participante = @nome_participante,
      telefone_participante = @telefone_participante,
      tipo_pulseira = @tipo_pulseira,
      status_pulseira = @status_pulseira,
      entrou_evento = @entrou_evento,
      observacao = @observacao,
      cancelado = @cancelado
     WHERE id = @id`
  ).run({ ...payload, id: req.params.id });

  res.json(getPulseiraById(req.params.id));
});

app.delete('/api/pulseiras/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM pulseiras WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Pulseira nao encontrada.' });
    return;
  }

  db.prepare('UPDATE pulseiras SET cancelado = 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true, cancelled: true, record: getPulseiraById(req.params.id) });
});

app.post('/api/compras-ingressos/:id/comprovante', (req, res) => {
  compraIngressoComprovanteUpload.single('comprovante')(req, res, (err) => {
    if (err) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'O comprovante deve ter no maximo 8 MB.'
          : err.message || 'Nao foi possivel enviar o comprovante.';
      res.status(400).json({ error: message });
      return;
    }

    const compra = getCompraIngressoById(req.params.id);
    if (!compra) {
      removeLocalFile(req.file?.path);
      res.status(404).json({ error: 'Compra de ingressos nao encontrada.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Envie um arquivo de comprovante.' });
      return;
    }

    const previousFile = getComprovantePath(compra, comprovantesComprasIngressosDir);
    removeLocalFile(previousFile);

    db.prepare('UPDATE compras_ingressos SET comprovante_path = ? WHERE id = ?').run(req.file.filename, req.params.id);
    res.json(getCompraIngressoById(req.params.id));
  });
});

app.get('/api/compras-ingressos/:id/comprovante', (req, res) => {
  const compra = getCompraIngressoById(req.params.id);
  if (!compra) {
    res.status(404).json({ error: 'Compra de ingressos nao encontrada.' });
    return;
  }

  const comprovantePath = getComprovantePath(compra, comprovantesComprasIngressosDir);
  if (!comprovantePath || !fs.existsSync(comprovantePath)) {
    if (compra.comprovante_path) {
      db.prepare('UPDATE compras_ingressos SET comprovante_path = NULL WHERE id = ?').run(req.params.id);
    }
    res.status(404).json({ error: 'Comprovante nao encontrado.' });
    return;
  }

  res.sendFile(comprovantePath);
});

app.delete('/api/compras-ingressos/:id/comprovante', (req, res) => {
  const compra = getCompraIngressoById(req.params.id);
  if (!compra) {
    res.status(404).json({ error: 'Compra de ingressos nao encontrada.' });
    return;
  }

  const comprovantePath = getComprovantePath(compra, comprovantesComprasIngressosDir);
  removeLocalFile(comprovantePath);

  db.prepare('UPDATE compras_ingressos SET comprovante_path = NULL WHERE id = ?').run(req.params.id);
  res.json(getCompraIngressoById(req.params.id));
});

app.post('/api/ingressos/:id/comprovante', (req, res) => {
  comprovanteUpload.single('comprovante')(req, res, (err) => {
    if (err) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'O comprovante deve ter no maximo 8 MB.'
          : err.message || 'Nao foi possivel enviar o comprovante.';
      res.status(400).json({ error: message });
      return;
    }

    const ingresso = getIngressoById(req.params.id);
    if (!ingresso) {
      removeLocalFile(req.file?.path);
      res.status(404).json({ error: 'Ingresso nao encontrado.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Envie um arquivo de comprovante.' });
      return;
    }

    const previousFile = getComprovantePath(ingresso);
    removeLocalFile(previousFile);

    db.prepare('UPDATE ingressos SET comprovante_path = ? WHERE id = ?').run(req.file.filename, req.params.id);
    res.json(getIngressoById(req.params.id));
  });
});

app.get('/api/ingressos/:id/comprovante', (req, res) => {
  const ingresso = getIngressoById(req.params.id);
  if (!ingresso) {
    res.status(404).json({ error: 'Ingresso nao encontrado.' });
    return;
  }

  const comprovantePath = getComprovantePath(ingresso);
  if (!comprovantePath || !fs.existsSync(comprovantePath)) {
    res.status(404).json({ error: 'Comprovante nao encontrado.' });
    return;
  }

  res.sendFile(comprovantePath);
});

app.delete('/api/ingressos/:id/comprovante', (req, res) => {
  const ingresso = getIngressoById(req.params.id);
  if (!ingresso) {
    res.status(404).json({ error: 'Ingresso nao encontrado.' });
    return;
  }

  const comprovantePath = getComprovantePath(ingresso);
  removeLocalFile(comprovantePath);

  db.prepare('UPDATE ingressos SET comprovante_path = NULL WHERE id = ?').run(req.params.id);
  res.json(getIngressoById(req.params.id));
});

app.post('/api/financeiro/:id/comprovante', (req, res) => {
  financeiroComprovanteUpload.single('comprovante')(req, res, (err) => {
    if (err) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'O comprovante deve ter no maximo 8 MB.'
          : err.message || 'Nao foi possivel enviar o comprovante.';
      res.status(400).json({ error: message });
      return;
    }

    const lancamento = getFinanceiroById(req.params.id);
    if (!lancamento) {
      removeLocalFile(req.file?.path);
      res.status(404).json({ error: 'Lancamento financeiro nao encontrado.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Envie um arquivo de comprovante.' });
      return;
    }

    const previousFile = getComprovantePath(lancamento, comprovantesDir);
    removeLocalFile(previousFile);

    db.prepare('UPDATE financeiro SET comprovante_path = ? WHERE id = ?').run(req.file.filename, req.params.id);
    res.json(getFinanceiroById(req.params.id));
  });
});

app.get('/api/financeiro/:id/comprovante', (req, res) => {
  const lancamento = getFinanceiroById(req.params.id);
  if (!lancamento) {
    res.status(404).json({ error: 'Lancamento financeiro nao encontrado.' });
    return;
  }

  const comprovantePath = getComprovantePath(lancamento, comprovantesDir);
  if (!comprovantePath || !fs.existsSync(comprovantePath)) {
    res.status(404).json({ error: 'Comprovante nao encontrado.' });
    return;
  }

  res.sendFile(comprovantePath);
});

app.delete('/api/financeiro/:id/comprovante', (req, res) => {
  const lancamento = getFinanceiroById(req.params.id);
  if (!lancamento) {
    res.status(404).json({ error: 'Lancamento financeiro nao encontrado.' });
    return;
  }

  const comprovantePath = getComprovantePath(lancamento, comprovantesDir);
  removeLocalFile(comprovantePath);

  db.prepare('UPDATE financeiro SET comprovante_path = NULL WHERE id = ?').run(req.params.id);
  res.json(getFinanceiroById(req.params.id));
});

Object.keys(TABLES).forEach((table) => {
  app.use(`/api/${table}`, createCrudRouter(table));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Erro interno do servidor.' });
});

const server = app.listen(PORT, '127.0.0.1', () => {
  console.log(`Backend Controle Beneficente em http://127.0.0.1:${PORT}`);
  console.log(`Banco SQLite: ${dbPath}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Porta ${PORT} ja esta em uso. Feche outro backend do Controle Beneficente ou defina PORT=outra_porta.`);
    process.exit(1);
  }

  console.error('Erro ao iniciar o backend:', err);
  process.exit(1);
});
