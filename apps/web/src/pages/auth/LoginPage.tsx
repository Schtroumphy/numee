import { Link, useSearchParams } from 'react-router';
import { RETURN_PARAM, SIGN_UP_PATH } from '../../app/routes';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { FormError } from '../../components/ui/FormError';
import { useFullDocumentTitle } from '../../hooks/useDocumentTitle';
import { t } from '../../i18n';
import { useAuthForm } from './useAuthForm';

export function LoginPage() {
  useFullDocumentTitle(t('auth.login.documentTitle'));
  const form = useAuthForm('signIn');
  const [params] = useSearchParams();
  const returnTo = params.get(RETURN_PARAM);
  const signUpTo = returnTo
    ? `${SIGN_UP_PATH}?${RETURN_PARAM}=${encodeURIComponent(returnTo)}`
    : SIGN_UP_PATH;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-ink">{t('auth.login.title')}</h1>
      <form noValidate onSubmit={form.onSubmit} className="flex flex-col gap-4">
        {form.formError ? <FormError message={form.formError} /> : null}
        <Field
          label={t('auth.fields.email')}
          name="email"
          type="email"
          autoComplete="email"
          value={form.values.email}
          onChange={form.onChange('email')}
          error={form.errors.email}
          inputRef={form.refs.email}
        />
        <Field
          label={t('auth.fields.password')}
          name="password"
          type="password"
          autoComplete="current-password"
          value={form.values.password}
          onChange={form.onChange('password')}
          error={form.errors.password}
          inputRef={form.refs.password}
        />
        <Button type="submit" busy={form.pending}>
          {form.pending ? t('auth.login.submitting') : t('auth.login.submit')}
        </Button>
      </form>
      <p className="text-ink-muted">
        {t('auth.login.switchPrompt')}{' '}
        <Link to={signUpTo} className="rounded-control font-medium text-accent-strong underline">
          {t('auth.login.switchLink')}
        </Link>
      </p>
    </div>
  );
}
