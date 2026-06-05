import {
  AlertCircle,
  Banknote,
  Boxes,
  ClipboardList,
  Gauge,
  Gavel,
  HeartHandshake,
  Receipt,
  Ticket,
  Users,
  UtensilsCrossed,
  WalletCards
} from 'lucide-react';

const navItems = [
  { key: 'dashboard', label: 'Dashboard', icon: Gauge },
  { key: 'ingressos', label: 'Ingressos/Pulseiras', icon: Ticket },
  { key: 'doacoes', label: 'Doacoes', icon: HeartHandshake },
  { key: 'estoque', label: 'Estoque', icon: Boxes },
  { key: 'fichas', label: 'Fechamento do Bar', icon: UtensilsCrossed },
  { key: 'leilao', label: 'Leilao', icon: Gavel },
  { key: 'financeiro', label: 'Financeiro', icon: Banknote },
  { key: 'voluntarios', label: 'Voluntarios', icon: Users },
  { key: 'pessoas', label: 'Pessoas', icon: ClipboardList },
  { key: 'ocorrencias', label: 'Pendencias e Observacoes', icon: AlertCircle },
  { key: 'relatorio', label: 'Relatorio Final', icon: Receipt }
];

export default function Sidebar({ activePage, onNavigate }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 flex w-72 flex-col bg-ink text-white">
      <div className="border-b border-white/10 px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-lg bg-white/10 text-white">
            <WalletCards size={22} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">Controle Beneficente</p>
            <p className="text-xs text-white/60">Hospital do Cancer</p>
          </div>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <div className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.key;
            return (
              <button
                key={item.key}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-semibold transition ${
                  active ? 'bg-white text-ink shadow-sm' : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
                type="button"
                onClick={() => onNavigate(item.key)}
              >
                <Icon size={18} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </aside>
  );
}
