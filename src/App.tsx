import { Dashboard } from '@/components/layout/Dashboard';
import { Sidebar } from '@/components/layout/Sidebar';
import { StatusBar } from '@/components/layout/StatusBar';
import { TabBar } from '@/components/layout/TabBar';
import { TopBar } from '@/components/layout/TopBar';
import { ErrorModal } from '@/components/modals/ErrorModal';
import { RecoveryModal } from '@/components/modals/RecoveryModal';
import { SettingsModal } from '@/components/modals/SettingsModal';
import { UpdateModal } from '@/components/modals/UpdateModal';
import { PdfStudio } from '@/components/studios/PdfStudio';
import { SheetsStudio } from '@/components/studios/SheetsStudio';
import { WordStudio } from '@/components/studios/WordStudio';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { SplashScreen } from '@/components/ui/SplashScreen';
import { ToastContainer } from '@/components/ui/ToastContainer';
import { WelcomeScreen } from '@/components/welcome/WelcomeScreen';
import { OfflyProvider, useOffly } from '@/store/useOfflyStore';

function OfflyShell() {
  const { booting, workspace, tabs, activeTab, fullscreenEditing } = useOffly();

  if (booting) {
    return <SplashScreen />;
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-bg-primary text-text-primary">
      {!workspace ? (
        <WelcomeScreen />
      ) : (
        <>
          {!fullscreenEditing && <TopBar />}
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <Sidebar />
            <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-bg-primary">
              {!fullscreenEditing && <TabBar />}
              <div className="relative min-h-0 flex-1 overflow-hidden">
                {activeTab?.kind === 'dashboard' && <Dashboard />}
                {tabs.map((tab) => {
                  const isActive = tab.id === activeTab?.id;
                  if (tab.kind === 'word') {
                    return <WordStudio key={tab.id} tab={tab} isActive={isActive} />;
                  }
                  if (tab.kind === 'sheet') {
                    return <SheetsStudio key={tab.id} tab={tab} isActive={isActive} />;
                  }
                  if (tab.kind === 'pdf') {
                    return <PdfStudio key={tab.id} tab={tab} isActive={isActive} />;
                  }
                  return null;
                })}
              </div>
            </main>
          </div>
          {!fullscreenEditing && <StatusBar />}
        </>
      )}

      <SettingsModal />
      <UpdateModal />
      <RecoveryModal />
      <ErrorModal />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <OfflyProvider>
        <OfflyShell />
      </OfflyProvider>
    </ErrorBoundary>
  );
}
