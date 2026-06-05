import Sidebar from './Sidebar';

export default function Layout({ activePage, onNavigate, children }) {
  return (
    <div className="min-h-screen bg-mist text-slate-900">
      <Sidebar activePage={activePage} onNavigate={onNavigate} />
      <div className="pl-72">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-white/95 px-7 backdrop-blur">
          <div>
            <p className="text-sm font-semibold text-slate-950">Controle Beneficente</p>
            <p className="text-xs text-slate-500">Central administrativa local</p>
          </div>
          <div className="rounded-md border border-line bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600">
            Banco SQLite local
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1500px] px-7 py-6">{children}</main>
      </div>
    </div>
  );
}
