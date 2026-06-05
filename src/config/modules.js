const paymentOptions = [
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'pix', label: 'Pix' },
  { value: 'cartao', label: 'Cartao' },
  { value: 'outro', label: 'Outro' },
  { value: 'nao_informado', label: 'Nao informado' }
];

const yesNoOptions = [
  { value: 'sim', label: 'Sim' },
  { value: 'nao', label: 'Nao' }
];

const paymentStatusOptions = [
  { value: 'pago', label: 'Pago' },
  { value: 'pendente', label: 'Pendente' },
  { value: 'cancelado', label: 'Cancelado' }
];

const wristbandTypeOptions = [
  { value: 'consumidor', label: 'Consumidor' },
  { value: 'voluntario_funcionario', label: 'Voluntario/Funcionario' }
];

export const tableLabels = {
  pessoas: 'Pessoas',
  voluntarios: 'Voluntarios',
  compras_ingressos: 'Compras de Ingressos',
  pulseiras: 'Pulseiras/Participantes',
  ingressos: 'Ingressos',
  doacoes: 'Doacoes',
  estoque: 'Estoque',
  fichas: 'Fechamento do Bar',
  leilao: 'Leilao',
  financeiro: 'Financeiro',
  ocorrencias: 'Pendencias e Observacoes'
};

export const moduleConfigs = {
  ingressos: {
    title: 'Ingressos/Pulseiras',
    subtitle: '',
    endpoint: '/ingressos',
    primaryField: 'nome_comprador',
    deleteLabel: 'Cancelar',
    deleteTitle: 'Cancelar pulseira',
    deleteConfirmLabel: 'Cancelar registro',
    deleteMessage: 'Este registro sera marcado como cancelado e deixara de entrar nos calculos operacionais. Confirma o cancelamento?',
    searchFields: ['numero_pulseira', 'tipo_pulseira', 'nome_comprador', 'responsavel_venda', 'observacao'],
    statusFilter: 'status_pagamento',
    statusFilterLabel: 'Pagamento',
    filters: [
      { field: 'tipo_pulseira', label: 'Tipo' },
      { field: 'status_pagamento', label: 'Pagamento' },
      { field: 'status_pulseira', label: 'Pulseira' }
    ],
    columns: [
      { key: 'numero_pulseira', label: 'Pulseira' },
      { key: 'tipo_pulseira', label: 'Tipo', type: 'badge' },
      { key: 'nome_comprador', label: 'Pessoa' },
      { key: 'responsavel_venda', label: 'Responsavel' },
      { key: 'valor', label: 'Valor', type: 'currency' },
      { key: 'status_pagamento', label: 'Pagamento', type: 'badge' },
      { key: 'comprovante_path', label: 'Comprovante', type: 'attachmentStatus' },
      { key: 'status_pulseira', label: 'Pulseira', type: 'badge' },
      { key: 'entrou_evento', label: 'Entrou', type: 'badge' }
    ],
    fields: [
      { name: 'numero_pulseira', label: 'Numero da pulseira' },
      { name: 'tipo_pulseira', label: 'Tipo de pulseira', type: 'select', options: wristbandTypeOptions, defaultValue: 'consumidor' },
      { name: 'nome_comprador', label: 'Nome da pessoa', required: true },
      { name: 'responsavel_venda', label: 'Responsavel' },
      { name: 'valor', label: 'Valor', type: 'currency', defaultValue: '0,00' },
      { name: 'forma_pagamento', label: 'Forma de pagamento', type: 'select', options: paymentOptions, defaultValue: 'nao_informado' },
      { name: 'status_pagamento', label: 'Status do pagamento', type: 'select', options: paymentStatusOptions, defaultValue: 'pendente' },
      { name: 'comprovante_path', label: 'Comprovante de pagamento', type: 'attachment', accept: '.jpg,.jpeg,.png,.pdf', span: 2 },
      {
        name: 'status_pulseira',
        label: 'Status da pulseira',
        type: 'select',
        options: [
          { value: 'entregue', label: 'Entregue' },
          { value: 'nao_entregue', label: 'Nao entregue' }
        ],
        defaultValue: 'nao_entregue'
      },
      { name: 'entrou_evento', label: 'Entrou no evento', type: 'select', options: yesNoOptions, defaultValue: 'nao' },
      { name: 'observacao', label: 'Observacao', type: 'textarea', span: 2 }
    ]
  },
  doacoes: {
    title: 'Doacoes',
    subtitle: '',
    endpoint: '/doacoes',
    primaryField: 'item',
    deleteLabel: 'Cancelar',
    deleteTitle: 'Cancelar doacao',
    deleteConfirmLabel: 'Cancelar registro',
    deleteMessage: 'Esta doacao sera marcada como cancelada. Ela nao sera removida do historico. Confirma o cancelamento?',
    searchFields: ['codigo', 'doador', 'item', 'destino', 'status_recebimento', 'resultado_final', 'observacao'],
    statusFilter: 'status_recebimento',
    statusFilterLabel: 'Recebimento',
    filters: [
      { field: 'status_recebimento', label: 'Recebimento' },
      { field: 'resultado_final', label: 'Resultado' },
      { field: 'destino', label: 'Destino' }
    ],
    columns: [
      { key: 'codigo', label: 'Codigo' },
      { key: 'doador', label: 'Doador' },
      { key: 'item', label: 'Item' },
      { key: 'quantidade', label: 'Qtd.' },
      { key: 'unidade', label: 'Un.' },
      { key: 'valor_estimado', label: 'Valor estimado', type: 'currency' },
      { key: 'status_recebimento', label: 'Recebimento', type: 'badge' },
      { key: 'destino', label: 'Destino', type: 'badge' },
      { key: 'resultado_final', label: 'Resultado', type: 'badge' }
    ],
    fields: [
      { name: 'codigo', label: 'Codigo' },
      { name: 'doador', label: 'Doador' },
      { name: 'item', label: 'Item', required: true },
      { name: 'quantidade', label: 'Quantidade', type: 'number', step: '1', defaultValue: 0 },
      { name: 'unidade', label: 'Unidade' },
      { name: 'valor_estimado', label: 'Valor estimado', type: 'currency', defaultValue: '0,00' },
      {
        name: 'status_recebimento',
        label: 'Status do recebimento',
        type: 'select',
        options: [
          { value: 'prometido', label: 'Prometido' },
          { value: 'recebido', label: 'Recebido' },
          { value: 'cancelado', label: 'Cancelado' }
        ],
        defaultValue: 'prometido'
      },
      {
        name: 'destino',
        label: 'Destino',
        type: 'select',
        options: [
          { value: 'almoco', label: 'Almoco' },
          { value: 'bar', label: 'Bar' },
          { value: 'leilao', label: 'Leilao' },
          { value: 'venda direta', label: 'Venda direta' },
          { value: 'estrutura', label: 'Estrutura' },
          { value: 'estoque reserva', label: 'Estoque reserva' },
          { value: 'outro', label: 'Outro' }
        ],
        defaultValue: 'outro'
      },
      {
        name: 'resultado_final',
        label: 'Resultado final',
        type: 'select',
        options: [
          { value: 'pendente', label: 'Pendente' },
          { value: 'usado', label: 'Usado' },
          { value: 'vendido', label: 'Vendido' },
          { value: 'leiloado', label: 'Leiloado' },
          { value: 'sobrou', label: 'Sobrou' },
          { value: 'descartado', label: 'Descartado' },
          { value: 'devolvido', label: 'Devolvido' }
        ],
        defaultValue: 'pendente'
      },
      { name: 'observacao', label: 'Observacao', type: 'textarea', span: 2 }
    ]
  },
  estoque: {
    title: 'Estoque',
    subtitle: '',
    endpoint: '/estoque',
    primaryField: 'item',
    searchFields: ['item', 'categoria', 'origem', 'observacao'],
    statusFilter: 'categoria',
    statusFilterLabel: 'Categoria',
    columns: [
      { key: 'item', label: 'Item' },
      { key: 'categoria', label: 'Categoria', type: 'badge' },
      { key: 'entrada', label: 'Quantidade recebida' },
      { key: 'saida', label: 'Quantidade usada' },
      { key: 'saldo', label: 'Sobra' },
      { key: 'origem', label: 'Origem', type: 'badge' }
    ],
    fields: [
      { name: 'item', label: 'Item', required: true },
      {
        name: 'categoria',
        label: 'Categoria',
        type: 'select',
        options: [
          { value: 'bebida', label: 'Bebida' },
          { value: 'alimento', label: 'Alimento' },
          { value: 'carne', label: 'Carne' },
          { value: 'descartavel', label: 'Descartavel' },
          { value: 'prenda', label: 'Prenda' },
          { value: 'animal', label: 'Animal' },
          { value: 'estrutura', label: 'Estrutura' },
          { value: 'outro', label: 'Outro' }
        ],
        defaultValue: 'outro'
      },
      { name: 'entrada', label: 'Quantidade recebida', type: 'number', step: '0.01', defaultValue: 0 },
      { name: 'saida', label: 'Quantidade usada', type: 'number', step: '0.01', defaultValue: 0 },
      {
        name: 'origem',
        label: 'Origem',
        type: 'select',
        options: [
          { value: 'doacao', label: 'Doacao' },
          { value: 'compra', label: 'Compra' },
          { value: 'ajuste', label: 'Ajuste' }
        ],
        defaultValue: 'ajuste'
      },
      { name: 'observacao', label: 'Observacao', type: 'textarea', span: 2 }
    ]
  },
  fichas: {
    title: 'Fechamento do Bar',
    subtitle: '',
    endpoint: '/fichas',
    primaryField: 'tipo',
    searchFields: ['tipo', 'responsavel', 'turno', 'forma_pagamento', 'observacao'],
    statusFilter: 'turno',
    statusFilterLabel: 'Turno',
    columns: [
      { key: 'tipo', label: 'Item/Tipo' },
      { key: 'responsavel', label: 'Responsavel' },
      { key: 'turno', label: 'Turno' },
      { key: 'forma_pagamento', label: 'Pagamento', type: 'badge' },
      { key: 'valor_unitario', label: 'Valor unitario', type: 'currency' },
      { key: 'quantidade_emitida', label: 'Emitidas' },
      { key: 'quantidade_vendida', label: 'Vendidas' },
      { key: 'quantidade_recebida_bar', label: 'Recebidas no bar' },
      { key: 'total_vendido', label: 'Total vendido', type: 'computedCurrency' }
    ],
    fields: [
      { name: 'tipo', label: 'Item/Tipo vendido', required: true },
      { name: 'responsavel', label: 'Responsavel' },
      { name: 'turno', label: 'Turno' },
      { name: 'forma_pagamento', label: 'Forma de pagamento', type: 'select', options: paymentOptions, defaultValue: 'nao_informado' },
      { name: 'valor_unitario', label: 'Valor unitario', type: 'currency', defaultValue: '0,00' },
      { name: 'quantidade_emitida', label: 'Quantidade emitida', type: 'number', step: '1', defaultValue: 0 },
      { name: 'quantidade_vendida', label: 'Quantidade vendida', type: 'number', step: '1', defaultValue: 0 },
      { name: 'quantidade_recebida_bar', label: 'Recebidas no bar', type: 'number', step: '1', defaultValue: 0 },
      { name: 'observacao', label: 'Observacao', type: 'textarea', span: 2 }
    ]
  },
  leilao: {
    title: 'Leilao',
    subtitle: '',
    endpoint: '/leilao',
    primaryField: 'item',
    deleteLabel: 'Cancelar',
    deleteTitle: 'Cancelar lote',
    deleteConfirmLabel: 'Cancelar registro',
    deleteMessage: 'Este lote sera marcado como cancelado e deixara de entrar nos calculos operacionais. Confirma o cancelamento?',
    searchFields: ['codigo_lote', 'item', 'doador', 'comprador', 'observacao'],
    statusFilter: 'status_pagamento',
    statusFilterLabel: 'Pagamento',
    columns: [
      { key: 'codigo_lote', label: 'Lote' },
      { key: 'item', label: 'Item' },
      { key: 'doador', label: 'Doador' },
      { key: 'comprador', label: 'Comprador' },
      { key: 'valor_arrematado', label: 'Arrematado', type: 'currency' },
      { key: 'status_pagamento', label: 'Pagamento', type: 'badge' },
      { key: 'status_retirada', label: 'Retirada', type: 'badge' }
    ],
    fields: [
      { name: 'codigo_lote', label: 'Codigo do lote' },
      { name: 'item', label: 'Item', required: true },
      { name: 'doador', label: 'Doador' },
      { name: 'valor_estimado', label: 'Valor estimado', type: 'currency', defaultValue: '0,00' },
      { name: 'comprador', label: 'Comprador' },
      { name: 'valor_arrematado', label: 'Valor arrematado', type: 'currency', defaultValue: '0,00' },
      { name: 'forma_pagamento', label: 'Forma de pagamento', type: 'select', options: paymentOptions, defaultValue: 'nao_informado' },
      { name: 'status_pagamento', label: 'Status do pagamento', type: 'select', options: paymentStatusOptions, defaultValue: 'pendente' },
      {
        name: 'status_retirada',
        label: 'Status da retirada',
        type: 'select',
        options: [
          { value: 'retirado', label: 'Retirado' },
          { value: 'nao_retirado', label: 'Nao retirado' }
        ],
        defaultValue: 'nao_retirado'
      },
      { name: 'observacao', label: 'Observacao', type: 'textarea', span: 2 }
    ]
  },
  financeiro: {
    title: 'Financeiro',
    subtitle: '',
    endpoint: '/financeiro',
    primaryField: 'descricao',
    deleteLabel: 'Cancelar',
    deleteTitle: 'Cancelar lancamento financeiro',
    deleteConfirmLabel: 'Cancelar registro',
    deleteMessage: 'Este lancamento sera marcado como cancelado no livro-caixa oficial. Ele nao sera excluido do historico. Confirma o cancelamento?',
    searchFields: ['descricao', 'categoria', 'responsavel', 'observacao'],
    statusFilter: 'status',
    statusFilterLabel: 'Status',
    columns: [
      { key: 'tipo', label: 'Tipo', type: 'badge' },
      { key: 'categoria', label: 'Categoria' },
      { key: 'descricao', label: 'Descricao' },
      { key: 'valor', label: 'Valor', type: 'currency' },
      { key: 'forma_pagamento', label: 'Pagamento', type: 'badge' },
      { key: 'status', label: 'Status', type: 'badge' },
      { key: 'comprovante_path', label: 'Comprovante', type: 'attachmentStatus' },
      { key: 'responsavel', label: 'Responsavel' }
    ],
    fields: [
      {
        name: 'tipo',
        label: 'Tipo',
        type: 'select',
        options: [
          { value: 'receita', label: 'Receita' },
          { value: 'despesa', label: 'Despesa' }
        ],
        defaultValue: 'receita'
      },
      {
        name: 'categoria',
        label: 'Categoria',
        type: 'select',
        options: [
          { value: 'ingresso', label: 'Ingresso' },
          { value: 'bar', label: 'Bar' },
          { value: 'leilao', label: 'Leilao' },
          { value: 'doacao em dinheiro', label: 'Doacao em dinheiro' },
          { value: 'venda direta', label: 'Venda direta' },
          { value: 'comida', label: 'Comida' },
          { value: 'bebida', label: 'Bebida' },
          { value: 'estrutura', label: 'Estrutura' },
          { value: 'descartaveis', label: 'Descartaveis' },
          { value: 'transporte', label: 'Transporte' },
          { value: 'outro', label: 'Outro' }
        ],
        defaultValue: 'outro'
      },
      { name: 'descricao', label: 'Descricao', required: true },
      { name: 'valor', label: 'Valor', type: 'currency', defaultValue: '0,00' },
      { name: 'forma_pagamento', label: 'Forma de pagamento', type: 'select', options: paymentOptions, defaultValue: 'nao_informado' },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        options: [
          { value: 'confirmado', label: 'Confirmado' },
          { value: 'pendente', label: 'Pendente' },
          { value: 'cancelado', label: 'Cancelado' }
        ],
        defaultValue: 'confirmado'
      },
      { name: 'responsavel', label: 'Responsavel' },
      { name: 'comprovante_path', label: 'Comprovante', type: 'attachment', accept: '.jpg,.jpeg,.png,.pdf', span: 2 },
      { name: 'observacao', label: 'Observacao', type: 'textarea', span: 2 }
    ]
  },
  voluntarios: {
    title: 'Voluntarios',
    subtitle: '',
    endpoint: '/voluntarios',
    primaryField: 'nome',
    searchFields: ['nome', 'telefone', 'setor', 'funcao', 'responsavel', 'observacao'],
    statusFilter: 'setor',
    statusFilterLabel: 'Setor',
    columns: [
      { key: 'nome', label: 'Nome' },
      { key: 'telefone', label: 'Telefone' },
      { key: 'setor', label: 'Setor', type: 'badge' },
      { key: 'funcao', label: 'Funcao' },
      { key: 'horario', label: 'Horario' },
      { key: 'responsavel', label: 'Responsavel' }
    ],
    fields: [
      { name: 'nome', label: 'Nome', required: true },
      { name: 'telefone', label: 'Telefone' },
      { name: 'setor', label: 'Setor' },
      { name: 'funcao', label: 'Funcao' },
      { name: 'horario', label: 'Horario' },
      { name: 'responsavel', label: 'Responsavel' },
      { name: 'observacao', label: 'Observacao', type: 'textarea', span: 2 }
    ]
  },
  // Pessoas ainda nao esta integrado como cadastro-mestre nos demais modulos.
  // Por enquanto, os outros cadastros guardam nomes em texto livre para manter o MVP simples.
  pessoas: {
    title: 'Pessoas',
    subtitle: '',
    endpoint: '/pessoas',
    primaryField: 'nome',
    searchFields: ['nome', 'telefone', 'tipo', 'observacao'],
    statusFilter: 'tipo',
    statusFilterLabel: 'Tipo',
    columns: [
      { key: 'nome', label: 'Nome' },
      { key: 'telefone', label: 'Telefone' },
      { key: 'tipo', label: 'Tipo', type: 'badge' },
      { key: 'observacao', label: 'Observacao' }
    ],
    fields: [
      { name: 'nome', label: 'Nome', required: true },
      { name: 'telefone', label: 'Telefone' },
      {
        name: 'tipo',
        label: 'Tipo',
        type: 'select',
        options: [
          { value: 'doador', label: 'Doador' },
          { value: 'comprador', label: 'Comprador' },
          { value: 'voluntario', label: 'Voluntario' },
          { value: 'responsavel', label: 'Responsavel' },
          { value: 'outro', label: 'Outro' }
        ],
        defaultValue: 'outro'
      },
      { name: 'observacao', label: 'Observacao', type: 'textarea', span: 2 }
    ]
  },
  ocorrencias: {
    title: 'Pendencias e Observacoes',
    subtitle: '',
    endpoint: '/ocorrencias',
    primaryField: 'descricao',
    searchFields: ['setor', 'descricao', 'responsavel', 'prioridade', 'status', 'observacao'],
    statusFilter: 'status',
    statusFilterLabel: 'Status',
    columns: [
      { key: 'setor', label: 'Setor' },
      { key: 'descricao', label: 'Descricao' },
      { key: 'responsavel', label: 'Responsavel' },
      { key: 'prioridade', label: 'Prioridade', type: 'badge' },
      { key: 'status', label: 'Status', type: 'badge' }
    ],
    fields: [
      { name: 'setor', label: 'Setor' },
      { name: 'descricao', label: 'Descricao', required: true, type: 'textarea', span: 2 },
      { name: 'responsavel', label: 'Responsavel' },
      {
        name: 'prioridade',
        label: 'Prioridade',
        type: 'select',
        options: [
          { value: 'baixa', label: 'Baixa' },
          { value: 'media', label: 'Media' },
          { value: 'alta', label: 'Alta' }
        ],
        defaultValue: 'baixa'
      },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        options: [
          { value: 'aberto', label: 'Aberto' },
          { value: 'em_andamento', label: 'Em andamento' },
          { value: 'resolvido', label: 'Resolvido' }
        ],
        defaultValue: 'aberto'
      },
      { name: 'observacao', label: 'Observacao', type: 'textarea', span: 2 }
    ]
  }
};

export const exportTables = ['compras_ingressos', 'pulseiras', 'doacoes', 'estoque', 'fichas', 'leilao', 'financeiro'];
