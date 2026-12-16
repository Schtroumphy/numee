import { useNavigate } from 'react-router';
import { useSession, useSignOut } from '../api/auth';
import { LOGIN_PATH } from '../app/routes';
import { Button } from '../components/ui/Button';
import { t } from '../i18n';

/** Identité de la personne connectée et déconnexion (bas de la sidebar). */
export function UserMenu() {
  const { data } = useSession();
  const signOut = useSignOut();
  const navigate = useNavigate();
  const user = data?.user;

  const onSignOut = () => {
    signOut
      .mutateAsync()
      .then(() => navigate(LOGIN_PATH, { replace: true }))
      .catch(() => undefined);
  };

  return (
    <div className="flex flex-col gap-2" aria-label={t('auth.userMenu.label')} role="group">
      {user ? <p className="truncate font-medium text-ink">{user.name || user.email}</p> : null}
      <Button variant="secondary" busy={signOut.isPending} onClick={onSignOut}>
        {signOut.isPending ? t('auth.signOut.pending') : t('auth.signOut.action')}
      </Button>
      {signOut.isError ? (
        <p role="alert" className="text-sm font-medium text-error">
          {t('auth.signOut.error')}
        </p>
      ) : null}
    </div>
  );
}
