const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const databaseDir = path.join(__dirname, 'database');
fs.mkdirSync(databaseDir, { recursive: true });

const comprasIngressosComprovantesDir = path.join(__dirname, 'uploads', 'comprovantes', 'compras-ingressos');
const legacyIngressosComprovantesDir = path.join(__dirname, 'uploads', 'comprovantes', 'ingressos');
fs.mkdirSync(comprasIngressosComprovantesDir, { recursive: true });

const dbPath = process.env.DB_PATH || path.join(databaseDir, 'controle-beneficente.sqlite');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const TABLES = {
  pessoas: ['nome', 'telefone', 'tipo', 'observacao'],
  voluntarios: ['nome', 'telefone', 'setor', 'funcao', 'horario', 'responsavel', 'observacao'],
  compras_ingressos: [
    'codigo_compra',
    'comprador_nome',
    'comprador_telefone',
    'responsavel_venda',
    'quantidade_ingressos',
    'valor_unitario',
    'valor_total',
    'forma_pagamento',
    'status_pagamento',
    'comprovante_path',
    'data_pagamento',
    'id_transacao',
    'observacao',
    'cancelado'
  ],
  pulseiras: [
    'compra_id',
    'numero_pulseira',
    'nome_participante',
    'telefone_participante',
    'tipo_pulseira',
    'status_pulseira',
    'entrou_evento',
    'observacao',
    'cancelado'
  ],
  ingressos: [
    'numero_pulseira',
    'tipo_pulseira',
    'nome_comprador',
    'responsavel_venda',
    'valor',
    'forma_pagamento',
    'status_pagamento',
    'status_pulseira',
    'entrou_evento',
    'comprovante_path',
    'observacao'
  ],
  doacoes: [
    'codigo',
    'doador',
    'item',
    'quantidade',
    'unidade',
    'valor_estimado',
    'status_recebimento',
    'destino',
    'resultado_final',
    'observacao'
  ],
  estoque: ['item', 'categoria', 'entrada', 'saida', 'saldo', 'origem', 'observacao'],
  fichas: [
    'tipo',
    'responsavel',
    'turno',
    'valor_unitario',
    'quantidade_emitida',
    'quantidade_vendida',
    'quantidade_recebida_bar',
    'forma_pagamento',
    'observacao'
  ],
  leilao: [
    'codigo_lote',
    'item',
    'doador',
    'valor_estimado',
    'comprador',
    'valor_arrematado',
    'forma_pagamento',
    'status_pagamento',
    'status_retirada',
    'observacao'
  ],
  financeiro: [
    'tipo',
    'categoria',
    'descricao',
    'valor',
    'forma_pagamento',
    'status',
    'responsavel',
    'comprovante_path',
    'observacao'
  ],
  ocorrencias: ['setor', 'descricao', 'responsavel', 'prioridade', 'status', 'observacao']
};

const REQUIRED_FIELDS = {
  pessoas: ['nome'],
  voluntarios: ['nome'],
  compras_ingressos: ['comprador_nome'],
  pulseiras: [],
  ingressos: ['nome_comprador'],
  doacoes: ['item'],
  estoque: ['item'],
  fichas: ['tipo'],
  leilao: ['item'],
  financeiro: ['descricao'],
  ocorrencias: ['descricao']
};

const NUMERIC_FIELDS = new Set([
  'valor',
  'valor_estimado',
  'entrada',
  'saida',
  'saldo',
  'valor_unitario',
  'valor_total',
  'valor_arrematado'
]);

const INTEGER_FIELDS = new Set([
  'compra_id',
  'cancelado',
  'quantidade',
  'quantidade_ingressos',
  'quantidade_emitida',
  'quantidade_vendida',
  'quantidade_recebida_bar'
]);

function parseNumber(value) {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;

  const text = String(value).trim();
  if (!text) return 0;

  const sanitized = text.replace(/[^\d,.-]/g, '');
  const lastComma = sanitized.lastIndexOf(',');
  const lastDot = sanitized.lastIndexOf('.');
  const decimalSeparator = lastComma > lastDot ? ',' : '.';
  const withoutThousands =
    decimalSeparator === ','
      ? sanitized.replace(/\./g, '').replace(',', '.')
      : sanitized.replace(/,/g, '');
  const normalized = withoutThousands.replace(/\s/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizePayload(table, data) {
  const columns = TABLES[table];
  if (!columns) return {};

  return columns.reduce((payload, column) => {
    if (!Object.prototype.hasOwnProperty.call(data, column)) return payload;

    if (NUMERIC_FIELDS.has(column)) {
      payload[column] = parseNumber(data[column]);
      return payload;
    }

    if (INTEGER_FIELDS.has(column)) {
      const parsed = parseNumber(data[column]);
      payload[column] = Math.trunc(parsed);
      return payload;
    }

    payload[column] = data[column] === '' ? null : data[column];
    return payload;
  }, {});
}

function withDerivedFields(table, payload, existing = {}) {
  if (table === 'compras_ingressos') {
    const hasQuantidade = Object.prototype.hasOwnProperty.call(payload, 'quantidade_ingressos');
    const hasValorUnitario = Object.prototype.hasOwnProperty.call(payload, 'valor_unitario');
    const hasValorTotal = Object.prototype.hasOwnProperty.call(payload, 'valor_total');

    if (!hasValorTotal && (hasQuantidade || hasValorUnitario)) {
      const quantidade = hasQuantidade ? payload.quantidade_ingressos : parseNumber(existing.quantidade_ingressos || 1);
      const valorUnitario = hasValorUnitario ? payload.valor_unitario : parseNumber(existing.valor_unitario);
      return {
        ...payload,
        valor_total: quantidade * valorUnitario
      };
    }

    return payload;
  }

  if (table !== 'estoque') return payload;

  const hasEntrada = Object.prototype.hasOwnProperty.call(payload, 'entrada');
  const hasSaida = Object.prototype.hasOwnProperty.call(payload, 'saida');
  if (!hasEntrada && !hasSaida) return payload;

  const entrada = hasEntrada ? payload.entrada : parseNumber(existing.entrada);
  const saida = hasSaida ? payload.saida : parseNumber(existing.saida);
  return {
    ...payload,
    saldo: entrada - saida
  };
}

function getMissingRequiredFields(table, payload, existing = {}) {
  const requiredFields = REQUIRED_FIELDS[table] || [];
  const merged = { ...existing, ...payload };

  return requiredFields.filter((field) => {
    const value = merged[field];
    return value === undefined || value === null || String(value).trim() === '';
  });
}

function createSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pessoas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      telefone TEXT,
      tipo TEXT DEFAULT 'outro',
      observacao TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS voluntarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      telefone TEXT,
      setor TEXT,
      funcao TEXT,
      horario TEXT,
      responsavel TEXT,
      observacao TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS compras_ingressos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo_compra TEXT,
      comprador_nome TEXT NOT NULL,
      comprador_telefone TEXT,
      responsavel_venda TEXT,
      quantidade_ingressos INTEGER DEFAULT 1,
      valor_unitario REAL DEFAULT 0,
      valor_total REAL DEFAULT 0,
      forma_pagamento TEXT DEFAULT 'nao_informado',
      status_pagamento TEXT DEFAULT 'pendente',
      comprovante_path TEXT,
      data_pagamento TEXT,
      id_transacao TEXT,
      observacao TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      cancelado INTEGER DEFAULT 0,
      ingresso_legacy_id INTEGER UNIQUE
    );

    CREATE TABLE IF NOT EXISTS pulseiras (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      compra_id INTEGER,
      numero_pulseira TEXT,
      nome_participante TEXT,
      telefone_participante TEXT,
      tipo_pulseira TEXT DEFAULT 'pagante',
      status_pulseira TEXT DEFAULT 'nao_entregue',
      entrou_evento TEXT DEFAULT 'nao',
      observacao TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      cancelado INTEGER DEFAULT 0,
      ingresso_legacy_id INTEGER UNIQUE,
      FOREIGN KEY (compra_id) REFERENCES compras_ingressos(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS ingressos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      numero_pulseira TEXT,
      tipo_pulseira TEXT DEFAULT 'consumidor',
      nome_comprador TEXT,
      responsavel_venda TEXT,
      valor REAL DEFAULT 0,
      forma_pagamento TEXT DEFAULT 'nao_informado',
      status_pagamento TEXT DEFAULT 'pendente',
      status_pulseira TEXT DEFAULT 'nao_entregue',
      entrou_evento TEXT DEFAULT 'nao',
      comprovante_path TEXT,
      observacao TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS doacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo TEXT,
      doador TEXT,
      item TEXT NOT NULL,
      quantidade INTEGER DEFAULT 0,
      unidade TEXT,
      valor_estimado REAL DEFAULT 0,
      status_recebimento TEXT DEFAULT 'prometido',
      destino TEXT DEFAULT 'outro',
      resultado_final TEXT DEFAULT 'pendente',
      observacao TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS estoque (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item TEXT NOT NULL,
      categoria TEXT DEFAULT 'outro',
      entrada REAL DEFAULT 0,
      saida REAL DEFAULT 0,
      saldo REAL DEFAULT 0,
      origem TEXT DEFAULT 'ajuste',
      observacao TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS fichas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tipo TEXT NOT NULL,
      responsavel TEXT,
      turno TEXT,
      valor_unitario REAL DEFAULT 0,
      quantidade_emitida INTEGER DEFAULT 0,
      quantidade_vendida INTEGER DEFAULT 0,
      quantidade_recebida_bar INTEGER DEFAULT 0,
      forma_pagamento TEXT DEFAULT 'nao_informado',
      observacao TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS leilao (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo_lote TEXT,
      item TEXT NOT NULL,
      doador TEXT,
      valor_estimado REAL DEFAULT 0,
      comprador TEXT,
      valor_arrematado REAL DEFAULT 0,
      forma_pagamento TEXT DEFAULT 'nao_informado',
      status_pagamento TEXT DEFAULT 'pendente',
      status_retirada TEXT DEFAULT 'nao_retirado',
      observacao TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS financeiro (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tipo TEXT NOT NULL DEFAULT 'receita',
      categoria TEXT DEFAULT 'outro',
      descricao TEXT NOT NULL,
      valor REAL DEFAULT 0,
      forma_pagamento TEXT DEFAULT 'nao_informado',
      status TEXT DEFAULT 'confirmado',
      responsavel TEXT,
      comprovante_path TEXT,
      observacao TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS ocorrencias (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      setor TEXT,
      descricao TEXT NOT NULL,
      responsavel TEXT,
      prioridade TEXT DEFAULT 'baixa',
      status TEXT DEFAULT 'aberto',
      observacao TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `);
}

function columnExists(table, column) {
  return db.prepare(`PRAGMA table_info(${table})`).all().some((info) => info.name === column);
}

function addColumnIfMissing(table, column, definition) {
  if (!columnExists(table, column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

function copyLegacyComprovante(filename) {
  if (!filename) return null;

  const safeFilename = path.basename(filename);
  const currentFile = path.join(comprasIngressosComprovantesDir, safeFilename);
  if (fs.existsSync(currentFile)) return safeFilename;

  const legacyFile = path.join(legacyIngressosComprovantesDir, safeFilename);
  if (fs.existsSync(legacyFile)) {
    fs.copyFileSync(legacyFile, currentFile);
  }

  return safeFilename;
}

function normalizeLegacyTipoPulseira(tipo) {
  if (tipo === 'voluntario_funcionario' || tipo === 'equipe') return 'equipe';
  if (tipo === 'cortesia') return 'cortesia';
  return 'pagante';
}

function migrateLegacyIngressos() {
  const legacyRows = db
    .prepare(
      `SELECT *
       FROM ingressos
       WHERE id NOT IN (
         SELECT ingresso_legacy_id FROM compras_ingressos WHERE ingresso_legacy_id IS NOT NULL
       )
       ORDER BY id`
    )
    .all();

  if (!legacyRows.length) return;

  const insertCompra = db.prepare(`
    INSERT INTO compras_ingressos (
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
      created_at,
      cancelado,
      ingresso_legacy_id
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
      @created_at,
      @cancelado,
      @ingresso_legacy_id
    )
  `);

  const insertPulseira = db.prepare(`
    INSERT INTO pulseiras (
      compra_id,
      numero_pulseira,
      nome_participante,
      telefone_participante,
      tipo_pulseira,
      status_pulseira,
      entrou_evento,
      observacao,
      created_at,
      cancelado,
      ingresso_legacy_id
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
      @created_at,
      @cancelado,
      @ingresso_legacy_id
    )
  `);

  const migration = db.transaction((rows) => {
    rows.forEach((row) => {
      const tipoPulseira = normalizeLegacyTipoPulseira(row.tipo_pulseira);
      const valor = parseNumber(row.valor);
      const cancelado = row.status_pagamento === 'cancelado' ? 1 : 0;
      const info = insertCompra.run({
        codigo_compra: `LEG-${row.id}`,
        comprador_nome: row.nome_comprador || 'Comprador nao informado',
        comprador_telefone: null,
        responsavel_venda: row.responsavel_venda || null,
        quantidade_ingressos: 1,
        valor_unitario: valor,
        valor_total: valor,
        forma_pagamento: row.forma_pagamento || 'nao_informado',
        status_pagamento: row.status_pagamento || 'pendente',
        comprovante_path: copyLegacyComprovante(row.comprovante_path),
        data_pagamento: null,
        id_transacao: null,
        observacao: row.observacao || null,
        created_at: row.created_at || null,
        cancelado,
        ingresso_legacy_id: row.id
      });

      insertPulseira.run({
        compra_id: info.lastInsertRowid,
        numero_pulseira: row.numero_pulseira || null,
        nome_participante: row.nome_comprador || null,
        telefone_participante: null,
        tipo_pulseira: tipoPulseira,
        status_pulseira: row.status_pulseira || 'nao_entregue',
        entrou_evento: row.entrou_evento || 'nao',
        observacao: row.observacao || null,
        created_at: row.created_at || null,
        cancelado,
        ingresso_legacy_id: row.id
      });
    });
  });

  migration(legacyRows);
}

function runMigrations() {
  addColumnIfMissing('compras_ingressos', 'codigo_compra', 'TEXT');
  addColumnIfMissing('compras_ingressos', 'comprador_nome', 'TEXT');
  addColumnIfMissing('compras_ingressos', 'comprador_telefone', 'TEXT');
  addColumnIfMissing('compras_ingressos', 'responsavel_venda', 'TEXT');
  addColumnIfMissing('compras_ingressos', 'quantidade_ingressos', 'INTEGER DEFAULT 1');
  addColumnIfMissing('compras_ingressos', 'valor_unitario', 'REAL DEFAULT 0');
  addColumnIfMissing('compras_ingressos', 'valor_total', 'REAL DEFAULT 0');
  addColumnIfMissing('compras_ingressos', 'forma_pagamento', "TEXT DEFAULT 'nao_informado'");
  addColumnIfMissing('compras_ingressos', 'status_pagamento', "TEXT DEFAULT 'pendente'");
  addColumnIfMissing('compras_ingressos', 'comprovante_path', 'TEXT');
  addColumnIfMissing('compras_ingressos', 'data_pagamento', 'TEXT');
  addColumnIfMissing('compras_ingressos', 'id_transacao', 'TEXT');
  addColumnIfMissing('compras_ingressos', 'observacao', 'TEXT');
  addColumnIfMissing('compras_ingressos', 'cancelado', 'INTEGER DEFAULT 0');
  addColumnIfMissing('compras_ingressos', 'ingresso_legacy_id', 'INTEGER');

  addColumnIfMissing('pulseiras', 'compra_id', 'INTEGER');
  addColumnIfMissing('pulseiras', 'numero_pulseira', 'TEXT');
  addColumnIfMissing('pulseiras', 'nome_participante', 'TEXT');
  addColumnIfMissing('pulseiras', 'telefone_participante', 'TEXT');
  addColumnIfMissing('pulseiras', 'tipo_pulseira', "TEXT DEFAULT 'pagante'");
  addColumnIfMissing('pulseiras', 'status_pulseira', "TEXT DEFAULT 'nao_entregue'");
  addColumnIfMissing('pulseiras', 'entrou_evento', "TEXT DEFAULT 'nao'");
  addColumnIfMissing('pulseiras', 'observacao', 'TEXT');
  addColumnIfMissing('pulseiras', 'cancelado', 'INTEGER DEFAULT 0');
  addColumnIfMissing('pulseiras', 'ingresso_legacy_id', 'INTEGER');

  if (!columnExists('ingressos', 'tipo_pulseira')) {
    db.exec(`
      ALTER TABLE ingressos ADD COLUMN tipo_pulseira TEXT DEFAULT 'consumidor';
      UPDATE ingressos
      SET tipo_pulseira = 'consumidor'
      WHERE tipo_pulseira IS NULL OR tipo_pulseira = '';
    `);
  }

  if (!columnExists('ingressos', 'comprovante_path')) {
    db.exec('ALTER TABLE ingressos ADD COLUMN comprovante_path TEXT;');
  }

  if (!columnExists('financeiro', 'comprovante_path')) {
    db.exec('ALTER TABLE financeiro ADD COLUMN comprovante_path TEXT;');
  }

  ['compras_ingressos', 'ingressos', 'leilao', 'financeiro'].forEach((table) => {
    db.prepare(
      `UPDATE ${table}
       SET forma_pagamento = 'nao_informado'
       WHERE forma_pagamento IS NULL OR forma_pagamento = '' OR forma_pagamento = 'pendente'`
    ).run();
  });

  db.exec(`
    UPDATE compras_ingressos
    SET
      codigo_compra = COALESCE(NULLIF(codigo_compra, ''), 'COMP-' || id),
      quantidade_ingressos = CASE WHEN quantidade_ingressos IS NULL OR quantidade_ingressos < 1 THEN 1 ELSE quantidade_ingressos END,
      valor_unitario = COALESCE(valor_unitario, 0),
      valor_total = COALESCE(valor_total, quantidade_ingressos * COALESCE(valor_unitario, 0)),
      status_pagamento = COALESCE(NULLIF(status_pagamento, ''), 'pendente'),
      forma_pagamento = COALESCE(NULLIF(forma_pagamento, ''), 'nao_informado'),
      cancelado = COALESCE(cancelado, 0);

    UPDATE pulseiras
    SET
      tipo_pulseira = COALESCE(NULLIF(tipo_pulseira, ''), 'pagante'),
      status_pulseira = COALESCE(NULLIF(status_pulseira, ''), 'nao_entregue'),
      entrou_evento = COALESCE(NULLIF(entrou_evento, ''), 'nao'),
      cancelado = COALESCE(cancelado, 0);

    CREATE INDEX IF NOT EXISTS idx_pulseiras_compra_id ON pulseiras(compra_id);
    CREATE INDEX IF NOT EXISTS idx_compras_status ON compras_ingressos(status_pagamento, cancelado);
  `);

  migrateLegacyIngressos();

  if (!columnExists('doacoes', 'status_recebimento')) {
    db.exec("ALTER TABLE doacoes ADD COLUMN status_recebimento TEXT DEFAULT 'prometido';");
  }

  if (!columnExists('doacoes', 'resultado_final')) {
    db.exec("ALTER TABLE doacoes ADD COLUMN resultado_final TEXT DEFAULT 'pendente';");
  }

  if (columnExists('doacoes', 'status')) {
    db.exec(`
      UPDATE doacoes
      SET
        status_recebimento = CASE
          WHEN status = 'cancelado' THEN 'cancelado'
          WHEN status IN ('recebido', 'usado', 'vendido', 'leiloado', 'sobrando') THEN 'recebido'
          ELSE 'prometido'
        END,
        resultado_final = CASE
          WHEN status = 'usado' THEN 'usado'
          WHEN status = 'vendido' THEN 'vendido'
          WHEN status = 'leiloado' THEN 'leiloado'
          WHEN status = 'sobrando' THEN 'sobrou'
          ELSE COALESCE(NULLIF(resultado_final, ''), 'pendente')
        END
      WHERE status IS NOT NULL
        AND (
          status_recebimento IS NULL
          OR status_recebimento = ''
          OR (status_recebimento = 'prometido' AND (resultado_final IS NULL OR resultado_final = '' OR resultado_final = 'pendente'))
        );
    `);
  }

  db.exec(`
    UPDATE doacoes
    SET
      status_recebimento = COALESCE(NULLIF(status_recebimento, ''), 'prometido'),
      resultado_final = COALESCE(NULLIF(resultado_final, ''), 'pendente');
  `);

  ['responsavel', 'turno', 'forma_pagamento'].forEach((column) => {
    if (!columnExists('fichas', column)) {
      const defaultValue = column === 'forma_pagamento' ? " DEFAULT 'nao_informado'" : '';
      db.exec(`ALTER TABLE fichas ADD COLUMN ${column} TEXT${defaultValue};`);
    }
  });

  db.exec(`
    UPDATE fichas
    SET forma_pagamento = 'nao_informado'
    WHERE forma_pagamento IS NULL OR forma_pagamento = '' OR forma_pagamento = 'pendente';
  `);

  if (!columnExists('ocorrencias', 'responsavel')) {
    db.exec('ALTER TABLE ocorrencias ADD COLUMN responsavel TEXT;');
  }

  if (!columnExists('ocorrencias', 'prioridade')) {
    db.exec("ALTER TABLE ocorrencias ADD COLUMN prioridade TEXT DEFAULT 'baixa';");
  }

  if (!columnExists('ocorrencias', 'status')) {
    db.exec("ALTER TABLE ocorrencias ADD COLUMN status TEXT DEFAULT 'aberto';");
  }

  if (columnExists('ocorrencias', 'gravidade')) {
    db.exec(`
      UPDATE ocorrencias
      SET prioridade = COALESCE(NULLIF(prioridade, ''), COALESCE(NULLIF(gravidade, ''), 'baixa'));
    `);
  }

  if (columnExists('ocorrencias', 'resolvido')) {
    db.exec(`
      UPDATE ocorrencias
      SET status = CASE
        WHEN (status IS NULL OR status = '') AND resolvido = 'sim' THEN 'resolvido'
        ELSE COALESCE(NULLIF(status, ''), 'aberto')
      END;
    `);
  }

  db.exec(`
    UPDATE ocorrencias
    SET
      prioridade = COALESCE(NULLIF(prioridade, ''), 'baixa'),
      status = COALESCE(NULLIF(status, ''), 'aberto');

    UPDATE estoque
    SET saldo = COALESCE(entrada, 0) - COALESCE(saida, 0);
  `);
}

function insertRow(table, row) {
  const columns = Object.keys(row).filter((column) => TABLES[table].includes(column));
  const placeholders = columns.map((column) => `@${column}`).join(', ');
  const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`;
  return db.prepare(sql).run(row);
}

function hasAnyData() {
  return Object.keys(TABLES).some((table) => {
    const row = db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get();
    return row.total > 0;
  });
}

function seedDemoData() {
  if (hasAnyData()) return;

  // Dados de demonstracao desativados por padrao. O sistema inicia com banco vazio.
  // Para uso manual em desenvolvimento, chame seedDemoData() explicitamente.
  const seed = db.transaction(() => {
    [
      { nome: 'Ana Souza', telefone: '(11) 90000-1000', tipo: 'responsavel', observacao: 'Organizacao geral' },
      { nome: 'Carlos Lima', telefone: '(11) 90000-2000', tipo: 'doador', observacao: 'Doador recorrente' },
      { nome: 'Marina Rocha', telefone: '(11) 90000-3000', tipo: 'comprador', observacao: 'Comprou mesa familiar' }
    ].forEach((row) => insertRow('pessoas', row));

    [
      {
        nome: 'Beatriz Alves',
        telefone: '(11) 98888-0101',
        setor: 'Bar',
        funcao: 'Controle de fichas',
        horario: '12h as 18h',
        responsavel: 'Ana Souza',
        observacao: 'Chega antes da abertura'
      },
      {
        nome: 'Joao Martins',
        telefone: '(11) 97777-0202',
        setor: 'Entrada',
        funcao: 'Pulseiras',
        horario: '10h as 15h',
        responsavel: 'Carlos Lima',
        observacao: 'Levar lista impressa'
      }
    ].forEach((row) => insertRow('voluntarios', row));

    [
      {
        numero_pulseira: 'P-001',
        tipo_pulseira: 'consumidor',
        nome_comprador: 'Marina Rocha',
        responsavel_venda: 'Ana Souza',
        valor: 80,
        forma_pagamento: 'pix',
        status_pagamento: 'pago',
        status_pulseira: 'entregue',
        entrou_evento: 'nao',
        observacao: 'Mesa 2'
      },
      {
        numero_pulseira: 'P-002',
        tipo_pulseira: 'consumidor',
        nome_comprador: 'Rafael Costa',
        responsavel_venda: 'Joao Martins',
        valor: 80,
        forma_pagamento: 'nao_informado',
        status_pagamento: 'pendente',
        status_pulseira: 'nao_entregue',
        entrou_evento: 'nao',
        observacao: 'Aguardando pix'
      },
      {
        numero_pulseira: 'P-003',
        tipo_pulseira: 'consumidor',
        nome_comprador: 'Patricia Nunes',
        responsavel_venda: 'Ana Souza',
        valor: 80,
        forma_pagamento: 'dinheiro',
        status_pagamento: 'pago',
        status_pulseira: 'entregue',
        entrou_evento: 'sim',
        observacao: ''
      },
      {
        numero_pulseira: 'E-001',
        tipo_pulseira: 'voluntario_funcionario',
        nome_comprador: 'Beatriz Alves',
        responsavel_venda: 'Ana Souza',
        valor: 0,
        forma_pagamento: 'outro',
        status_pagamento: 'pago',
        status_pulseira: 'entregue',
        entrou_evento: 'nao',
        observacao: 'Pulseira de equipe'
      }
    ].forEach((row) => insertRow('ingressos', row));

    [
      {
        codigo: 'D-001',
        doador: 'Mercado Central',
        item: 'Arroz',
        quantidade: 30,
        unidade: 'kg',
        valor_estimado: 180,
        status_recebimento: 'recebido',
        destino: 'almoco',
        resultado_final: 'pendente',
        observacao: 'Guardado no estoque'
      },
      {
        codigo: 'D-002',
        doador: 'Sitio Boa Vista',
        item: 'Bezerro',
        quantidade: 1,
        unidade: 'un',
        valor_estimado: 1200,
        status_recebimento: 'prometido',
        destino: 'leilao',
        resultado_final: 'pendente',
        observacao: 'Entrega na semana do evento'
      },
      {
        codigo: 'D-003',
        doador: 'Padaria Primavera',
        item: 'Paes',
        quantidade: 200,
        unidade: 'un',
        valor_estimado: 300,
        status_recebimento: 'recebido',
        destino: 'bar',
        resultado_final: 'pendente',
        observacao: ''
      }
    ].forEach((row) => insertRow('doacoes', row));

    [
      { item: 'Arroz', categoria: 'alimento', entrada: 30, saida: 5, saldo: 25, origem: 'doacao', observacao: 'D-001' },
      { item: 'Copo descartavel', categoria: 'descartavel', entrada: 500, saida: 0, saldo: 500, origem: 'compra', observacao: 'Compra inicial' },
      { item: 'Refrigerante lata', categoria: 'bebida', entrada: 120, saida: 18, saldo: 102, origem: 'compra', observacao: 'Bar' }
    ].forEach((row) => insertRow('estoque', row));

    [
      {
        tipo: 'Refrigerante',
        responsavel: 'Beatriz Alves',
        turno: 'Tarde',
        valor_unitario: 6,
        quantidade_emitida: 200,
        quantidade_vendida: 45,
        quantidade_recebida_bar: 38,
        forma_pagamento: 'dinheiro',
        observacao: 'Controle do bar'
      },
      {
        tipo: 'Almoco extra',
        responsavel: 'Beatriz Alves',
        turno: 'Tarde',
        valor_unitario: 35,
        quantidade_emitida: 60,
        quantidade_vendida: 12,
        quantidade_recebida_bar: 0,
        forma_pagamento: 'pix',
        observacao: 'Vendas avulsas'
      }
    ].forEach((row) => insertRow('fichas', row));

    [
      {
        codigo_lote: 'L-001',
        item: 'Cesta de produtos',
        doador: 'Mercado Central',
        valor_estimado: 250,
        comprador: 'Marina Rocha',
        valor_arrematado: 420,
        forma_pagamento: 'pix',
        status_pagamento: 'pago',
        status_retirada: 'retirado',
        observacao: ''
      },
      {
        codigo_lote: 'L-002',
        item: 'Bezerro',
        doador: 'Sitio Boa Vista',
        valor_estimado: 1200,
        comprador: 'Rafael Costa',
        valor_arrematado: 1500,
        forma_pagamento: 'nao_informado',
        status_pagamento: 'pendente',
        status_retirada: 'nao_retirado',
        observacao: 'Aguardando pagamento'
      }
    ].forEach((row) => insertRow('leilao', row));

    [
      {
        tipo: 'receita',
        categoria: 'ingresso',
        descricao: 'Venda inicial de ingressos',
        valor: 160,
        forma_pagamento: 'pix',
        status: 'confirmado',
        responsavel: 'Ana Souza',
        observacao: 'Lancamento manual de exemplo'
      },
      {
        tipo: 'receita',
        categoria: 'bar',
        descricao: 'Fichas vendidas no primeiro lote',
        valor: 270,
        forma_pagamento: 'dinheiro',
        status: 'confirmado',
        responsavel: 'Beatriz Alves',
        observacao: ''
      },
      {
        tipo: 'despesa',
        categoria: 'descartaveis',
        descricao: 'Compra de copos e pratos',
        valor: 220,
        forma_pagamento: 'cartao',
        status: 'confirmado',
        responsavel: 'Carlos Lima',
        observacao: ''
      },
      {
        tipo: 'despesa',
        categoria: 'transporte',
        descricao: 'Frete de mesas',
        valor: 180,
        forma_pagamento: 'nao_informado',
        status: 'pendente',
        responsavel: 'Ana Souza',
        observacao: 'Pagar no dia do evento'
      }
    ].forEach((row) => insertRow('financeiro', row));

    [
      {
        setor: 'Entrada',
        descricao: 'Confirmar quantidade de pulseiras reservas',
        responsavel: 'Joao Martins',
        prioridade: 'media',
        status: 'aberto',
        observacao: 'Verificar caixa separado'
      },
      {
        setor: 'Bar',
        descricao: 'Geladeira extra confirmada',
        responsavel: 'Beatriz Alves',
        prioridade: 'baixa',
        status: 'resolvido',
        observacao: ''
      }
    ].forEach((row) => insertRow('ocorrencias', row));
  });

  seed();
}

function initializeDatabase() {
  createSchema();
  runMigrations();
  // Dados de demonstracao desativados por padrao. O sistema inicia com banco vazio.
  // seedDemoData();
}

initializeDatabase();

module.exports = {
  db,
  dbPath,
  TABLES,
  REQUIRED_FIELDS,
  normalizePayload,
  withDerivedFields,
  getMissingRequiredFields,
  seedDemoData
};
