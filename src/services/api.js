const API_BASE = '/api';

function comprovantePath(endpoint, id) {
  return `${endpoint}/${id}/comprovante`;
}

async function request(path, options = {}) {
  const { headers: optionHeaders, ...requestOptions } = options;
  const isFormData = typeof FormData !== 'undefined' && requestOptions.body instanceof FormData;
  const headers = isFormData
    ? { ...(optionHeaders || {}) }
    : {
        'Content-Type': 'application/json',
        ...(optionHeaders || {})
      };

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...requestOptions,
      headers
    });
  } catch {
    throw new Error('Nao foi possivel conectar ao backend local. Verifique se o app iniciou corretamente.');
  }

  if (!response.ok) {
    let message = 'Erro ao comunicar com o servidor.';
    try {
      const body = await response.json();
      message = body.error || message;
    } catch {
      message = response.statusText || message;
    }

    throw new Error(message);
  }

  if (response.status === 204) return null;
  return response.json();
}

export const api = {
  list: (endpoint) => request(endpoint),
  create: (endpoint, data) =>
    request(endpoint, {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  update: (endpoint, id, data) =>
    request(`${endpoint}/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  remove: (endpoint, id) =>
    request(`${endpoint}/${id}`, {
      method: 'DELETE'
    }),
  uploadComprovante(endpoint, id, file) {
    const formData = new FormData();
    formData.append('comprovante', file);
    return request(comprovantePath(endpoint, id), {
      method: 'POST',
      body: formData
    });
  },
  removeComprovante: (endpoint, id) =>
    request(comprovantePath(endpoint, id), {
      method: 'DELETE'
    }),
  comprovanteUrl: (endpoint, id) => `${API_BASE}${comprovantePath(endpoint, id)}`,
  uploadIngressoComprovante(id, file) {
    return this.uploadComprovante('/ingressos', id, file);
  },
  removeIngressoComprovante: (id) =>
    api.removeComprovante('/ingressos', id),
  ingressoComprovanteUrl: (id) => api.comprovanteUrl('/ingressos', id),
  comprasPulseiras: (id) => request(`/compras-ingressos/${id}/pulseiras`),
  gerarPulseirasCompra: (id) =>
    request(`/compras-ingressos/${id}/gerar-pulseiras`, {
      method: 'POST'
    }),
  analisarComprovante: (data) =>
    request('/comprovantes/analisar', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  analisarComprovanteArquivo(file, data = {}) {
    const formData = new FormData();
    formData.append('comprovante', file);
    Object.entries(data).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        formData.append(key, value);
      }
    });
    return request('/comprovantes/analisar', {
      method: 'POST',
      body: formData
    });
  },
  dashboard: () => request('/dashboard'),
  report: () => request('/report'),
  async download(path, filename) {
    const response = await fetch(`${API_BASE}${path}`);
    if (!response.ok) {
      throw new Error('Nao foi possivel exportar o arquivo.');
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }
};
