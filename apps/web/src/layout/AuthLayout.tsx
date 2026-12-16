import { Outlet } from 'react-router';

/** Écran centré des pages d'authentification : ni sidebar ni panneau droit. */
export function AuthLayout() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-8">
      <div className="w-full max-w-md rounded-card border border-border bg-surface p-8">
        <Outlet />
      </div>
    </main>
  );
}
