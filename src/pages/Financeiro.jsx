import EntityPage from '../components/EntityPage';
import { moduleConfigs } from '../config/modules';

export default function Financeiro() {
  return <EntityPage config={moduleConfigs.financeiro} />;
}
