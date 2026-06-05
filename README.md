# Controle Beneficente

Aplicativo administrativo local para controle do evento beneficente Hospital do Cancer.

## Rodar

```bash
npm install
npm run dev
```

O comando `npm run dev` inicia:

- backend Express em `http://127.0.0.1:3333`;
- frontend Vite em `http://127.0.0.1:5173`;
- janela Electron do app.

## Banco local

O SQLite e criado automaticamente em:

```text
server/database/controle-beneficente.sqlite
```

Dados de demonstração desativados por padrão. O sistema inicia com banco vazio.

Para testes manuais de desenvolvimento, existe a funcao `seedDemoData()` em `server/db.cjs`, mas ela nao e executada automaticamente.

## Scripts

```bash
npm run dev
npm run build
npm run dev:server
npm run dev:vite
npm run dev:electron
```
