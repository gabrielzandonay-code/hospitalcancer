import EntityPage from '../components/EntityPage';
import { moduleConfigs } from '../config/modules';

export default function Leilao() {
  return <EntityPage config={moduleConfigs.leilao} />;
}
