import EntityPage from '../components/EntityPage';
import { moduleConfigs } from '../config/modules';

export default function Voluntarios() {
  return <EntityPage config={moduleConfigs.voluntarios} />;
}
