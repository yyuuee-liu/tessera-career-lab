import './product.css';
import { ProfileProvider } from './ProfileProvider';
import { UnderstandingProvider } from './UnderstandingProvider';
import { UnderstandingDrawer } from './UnderstandingDrawer';
import { OnboardingSheet } from './OnboardingSheet';
import { ProfilePage } from './ProfilePage';
import { HomePage } from './HomePage';
import { WorkspacePage } from './WorkspacePage';
import { TopBar } from './shell';
import { WorkspaceProvider, useWorkspace } from './workspace-context';
import { JdProvider } from './JdProvider';
import { JdImportDrawer } from './JdImportDrawer';

function RouteView() {
  const { pathname } = useWorkspace();
  if (pathname === '/profile') {
    return (
      <div className="tl-app">
        <TopBar />
        <ProfilePage />
      </div>
    );
  }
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
      <JdProvider>
        <ProfileProvider>
          <UnderstandingProvider>
            <RouteView />
            <OnboardingSheet />
            <UnderstandingDrawer />
            <JdImportDrawer />
          </UnderstandingProvider>
        </ProfileProvider>
      </JdProvider>
    </WorkspaceProvider>
  );
}
