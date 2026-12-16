import { Link, useSearchParams } from 'react-router';
import { LOGIN_PATH, RETURN_PARAM } from '../../app/routes';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { FormError } from '../../components/ui/FormError';
import { useFullDocumentTitle } from '../../hooks/useDocumentTitle';
import { t } from '../../i18n';
import { useAuthForm } from './useAuthForm';

export function SignUpPage() {
  useFullDocumentTitle(t('auth.signUp.documentTitle'));
  const form = useAuthForm('signUp');
  const [params] = useSearchParams();
  const returnTo = params.get(RETURN_PARAM);
  const loginTo = returnTo
    ? `${LOGIN_PATH}?${RETURN_PARAM}=${encodeURIComponent(returnTo)}`
    : LOGIN_PATH;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-ink">{t('auth.signUp.title')}</h1>
      <form noValidate onSubmit={form.onSubmit} className="flex flex-col gap-4">
        {form.formError ? <FormError message={form.formError} /> : null}
        <Field
          label={t('auth.fields.name')}
          name="name"
          type="text"
          autoComplete="name"
          value={form.values.name}
          onChange={form.onChange('name')}
          error={form.errors.name}
          inputRef={form.refs.name}
        />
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
          autoComplete="new-password"
          value={form.values.password}
          onChange={form.onChange('password')}
          error={form.errors.password}
          inputRef={form.refs.password}
        />
        <Button type="submit" busy={form.pending}>
          {form.pending ? t('auth.signUp.submitting') : t('auth.signUp.submit')}
        </Button>
      </form>
      <p className="text-ink-muted">
        {t('auth.signUp.switchPrompt')}{' '}
        <Link to={loginTo} className="rounded-control font-medium text-accent-strong underline">
          {t('auth.signUp.switchLink')}
        </Link>
      </p>
    </div>
  );
}
