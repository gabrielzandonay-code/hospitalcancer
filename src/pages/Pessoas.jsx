import EntityPage from '../components/EntityPage';
import { moduleConfigs } from '../config/modules';

export default function Pessoas() {
  return <EntityPage config={moduleConfigs.pessoas} />;
}
