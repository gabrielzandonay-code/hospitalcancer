const { createWorker } = require('tesseract.js');

async function run() {
  const filePath = process.argv[2];
  if (!filePath) {
    throw new Error('Arquivo nao informado para OCR.');
  }

  const worker = await createWorker('por');
  try {
    const result = await worker.recognize(filePath);
    process.stdout.write(JSON.stringify({ text: result.data?.text || '' }));
  } finally {
    await worker.terminate();
  }
}

run().catch((err) => {
  process.stderr.write(err.message || 'Falha no OCR.');
  process.exit(1);
});
