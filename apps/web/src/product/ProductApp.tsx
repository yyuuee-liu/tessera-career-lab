import './product.css';
import { HomePage } from './HomePage';
import { WorkspacePage } from './WorkspacePage';
import { TopBar } from './shell';
import { WorkspaceProvider, useWorkspace } from './workspace-context';

function RouteView() {
  const { pathname } = useWorkspace();
  if (pathname === '/workspace') return <WorkspacePage />;
  return (
    <div className="tl-app">
      <TopBar />
      <HomePage />
    </div>
  );
}

export default function ProductApp() {
  return (
    <WorkspaceProvider>
      <RouteView />
    </WorkspaceProvider>
  );
}
