import { Outlet } from 'react-router';
import { MAIN_CONTENT_ID, SkipLink } from './SkipLink';
import { RightPanel } from './RightPanel';
import { Sidebar } from './Sidebar';

/** Coquille desktop : sidebar, zone principale, panneau droit (ordre DOM = ordre de tabulation). */
export function AppLayout() {
  return (
    <>
      <SkipLink />
      <div className="flex min-h-screen min-w-(--layout-min-width)">
        <Sidebar />
        <main id={MAIN_CONTENT_ID} tabIndex={-1} className="min-w-0 flex-1 p-8">
          <Outlet />
        </main>
        <RightPanel />
      </div>
    </>
  );
}
