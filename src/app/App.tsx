// App shell (plan "Layout"): the safe-area padded shell that renders the current screen from app state.
import { useApp } from './AppProvider';
import { renderScreen } from './screens';

export function App() {
  const { state } = useApp();
  return <div className="app-shell">{renderScreen(state.screen.name)}</div>;
}
