const express = require('express');
const { db, TABLES, normalizePayload, withDerivedFields, getMissingRequiredFields } = require('../db.cjs');

const SOFT_DELETE = {
  financeiro: { field: 'status', value: 'cancelado' },
  doacoes: { field: 'status_recebimento', value: 'cancelado' },
  ingressos: { field: 'status_pagamento', value: 'cancelado' },
  leilao: { field: 'status_pagamento', value: 'cancelado' }
};

function getById(table, id) {
  return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
}

function createCrudRouter(table) {
  if (!TABLES[table]) {
    throw new Error(`Tabela nao configurada: ${table}`);
  }

  const router = express.Router();

  router.get('/', (req, res) => {
    const rows = db.prepare(`SELECT * FROM ${table} ORDER BY id DESC`).all();
    res.json(rows);
  });

  router.get('/:id', (req, res) => {
    const row = getById(table, req.params.id);
    if (!row) {
      res.status(404).json({ error: 'Registro nao encontrado.' });
      return;
    }

    res.json(row);
  });

  router.post('/', (req, res) => {
    const payload = withDerivedFields(table, normalizePayload(table, req.body || {}));
    const columns = Object.keys(payload);
    const missingFields = getMissingRequiredFields(table, payload);

    if (missingFields.length) {
      res.status(400).json({
        error: `Preencha os campos obrigatorios: ${missingFields.join(', ')}.`
      });
      return;
    }

    if (!columns.length) {
      res.status(400).json({ error: 'Nenhum campo valido foi enviado.' });
      return;
    }

    const placeholders = columns.map((column) => `@${column}`).join(', ');
    const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`;
    const info = db.prepare(sql).run(payload);

    res.status(201).json(getById(table, info.lastInsertRowid));
  });

  router.put('/:id', (req, res) => {
    const existing = getById(table, req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Registro nao encontrado.' });
      return;
    }

    const payload = withDerivedFields(table, normalizePayload(table, req.body || {}), existing);
    const columns = Object.keys(payload);
    const missingFields = getMissingRequiredFields(table, payload, existing);

    if (missingFields.length) {
      res.status(400).json({
        error: `Preencha os campos obrigatorios: ${missingFields.join(', ')}.`
      });
      return;
    }

    if (!columns.length) {
      res.status(400).json({ error: 'Nenhum campo valido foi enviado.' });
      return;
    }

    const assignments = columns.map((column) => `${column} = @${column}`).join(', ');
    db.prepare(`UPDATE ${table} SET ${assignments} WHERE id = @id`).run({ ...payload, id: req.params.id });

    res.json(getById(table, req.params.id));
  });

  router.delete('/:id', (req, res) => {
    const existing = getById(table, req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Registro nao encontrado.' });
      return;
    }

    const softDelete = SOFT_DELETE[table];
    if (softDelete) {
      db.prepare(`UPDATE ${table} SET ${softDelete.field} = ? WHERE id = ?`).run(softDelete.value, req.params.id);
      res.json({ ok: true, cancelled: true, record: getById(table, req.params.id) });
      return;
    }

    db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(req.params.id);
    res.json({ ok: true, deleted: existing });
  });

  return router;
}

module.exports = createCrudRouter;
