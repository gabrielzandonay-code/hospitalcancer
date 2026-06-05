import EntityPage from '../components/EntityPage';
import { moduleConfigs } from '../config/modules';

export default function Estoque() {
  return <EntityPage config={moduleConfigs.estoque} />;
}
