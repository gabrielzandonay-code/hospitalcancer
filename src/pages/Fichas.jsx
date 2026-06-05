import EntityPage from '../components/EntityPage';
import { moduleConfigs } from '../config/modules';

export default function Fichas() {
  return <EntityPage config={moduleConfigs.fichas} />;
}
