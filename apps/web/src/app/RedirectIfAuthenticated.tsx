import { Navigate, Outlet, useSearchParams } from 'react-router';
import { useSession } from '../api/auth';
import { safeReturnPath } from './return-path';
import { RETURN_PARAM } from './routes';
import { SessionLoading } from './SessionStatus';

/** Pages d'auth : une personne déjà connectée est renvoyée vers la cible validée ou l'accueil. */
export function RedirectIfAuthenticated() {
  const { data, isPending } = useSession();
  const [params] = useSearchParams();

  if (isPending) return <SessionLoading />;
  if (data) return <Navigate to={safeReturnPath(params.get(RETURN_PARAM))} replace />;
  return <Outlet />;
}
