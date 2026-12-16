import { Navigate, Outlet, useLocation } from 'react-router';
import { useSession } from '../api/auth';
import { LOGIN_PATH, RETURN_PARAM } from './routes';
import { SessionFailure, SessionLoading } from './SessionStatus';

/** Garde des pages protégées : rien n'est rendu avant la confirmation de la session (ADR 0008 §3). */
export function RequireAuth() {
  const { data, isPending, isError, refetch } = useSession();
  const location = useLocation();

  if (data === undefined) {
    if (isPending) return <SessionLoading />;
    if (isError) {
      return (
        <SessionFailure
          onRetry={() => {
            void refetch();
          }}
        />
      );
    }
  }
  if (data === null || data === undefined) {
    const target = `${location.pathname}${location.search}`;
    return <Navigate to={`${LOGIN_PATH}?${RETURN_PARAM}=${encodeURIComponent(target)}`} replace />;
  }
  return <Outlet />;
}
