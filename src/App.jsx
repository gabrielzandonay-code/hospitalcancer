import { useEffect, useMemo, useState } from 'react';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Doacoes from './pages/Doacoes';
import Estoque from './pages/Estoque';
import Fichas from './pages/Fichas';
import Financeiro from './pages/Financeiro';
import Ingressos from './pages/Ingressos';
import Leilao from './pages/Leilao';
import Ocorrencias from './pages/Ocorrencias';
import Pessoas from './pages/Pessoas';
import RelatorioFinal from './pages/RelatorioFinal';
import Voluntarios from './pages/Voluntarios';

const pages = {
  dashboard: Dashboard,
  ingressos: Ingressos,
  doacoes: Doacoes,
  estoque: Estoque,
  fichas: Fichas,
  leilao: Leilao,
  financeiro: Financeiro,
  voluntarios: Voluntarios,
  pessoas: Pessoas,
  ocorrencias: Ocorrencias,
  relatorio: RelatorioFinal
};

function getPageFromHash() {
  const page = window.location.hash.replace('#/', '') || 'dashboard';
  return pages[page] ? page : 'dashboard';
}

export default function App() {
  const [activePage, setActivePage] = useState(getPageFromHash);

  useEffect(() => {
    function handleHashChange() {
      setActivePage(getPageFromHash());
    }

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const Page = useMemo(() => pages[activePage] || Dashboard, [activePage]);

  function navigate(page) {
    window.location.hash = `/${page}`;
    setActivePage(page);
  }

  return (
    <Layout activePage={activePage} onNavigate={navigate}>
      <Page />
    </Layout>
  );
}
