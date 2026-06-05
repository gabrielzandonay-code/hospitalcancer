import { X } from 'lucide-react';

export default function Modal({ open, title, children, onClose }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/30">
      <button className="absolute inset-0 h-full w-full cursor-default" type="button" aria-label="Fechar" onClick={onClose} />
      <section className="relative h-full w-full max-w-2xl overflow-y-auto bg-white shadow-soft">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-950">{title}</h2>
          <button
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            type="button"
            title="Cancelar"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>
        <div className="px-6 py-5">{children}</div>
      </section>
    </div>
  );
}
