import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/useAuth.js';
import { Spinner } from '../components/ui.jsx';
import { loginDestination } from '../utils/navigation.js';
import { isAnnualCheckout } from '../../../shared/annualOffer.js';
import { LanguageSelector } from '../i18n/LanguageSelector.jsx';
import logo from '../marketing/assets/orbit-mark.webp';

export default function Login() {
  const { t, i18n } = useTranslation();
  const { loading, user, access, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Fallback labels work in both supported languages without requiring new keys.
  const arabic = i18n.resolvedLanguage?.startsWith('ar') || i18n.language?.startsWith('ar');
  const passwordToggleLabel = showPassword
    ? t('auth:hidePassword', { defaultValue: arabic ? 'إخفاء كلمة المرور' : 'Hide password' })
    : t('auth:showPassword', { defaultValue: arabic ? 'إظهار كلمة المرور' : 'Show password' });

  async function submit(event) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError('');
    try {
      const result = await login(identifier.trim(), password);
      navigate(loginDestination(params.get('next'), result.access?.eligible), { replace: true });
    } catch (failure) {
      setError(
        failure?.message ||
          t('auth:signInError', {
            defaultValue: arabic
              ? 'تعذّر تسجيل الدخول. حاول مرة أخرى.'
              : 'Unable to sign in. Please try again.',
          }),
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner label={t('auth:ui.openingOrbit')} />;
  if (user) return <Navigate to={loginDestination(params.get('next'), access?.eligible)} replace />;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f4f5f6] px-4 py-8 text-text sm:py-12">

      <div className="panel w-full max-w-[420px] p-6 sm:p-8">

        <header className="mb-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img src={logo} alt="" width="32" height="32" className="h-8 w-8 object-contain" />
            <span className="font-display text-xl font-bold tracking-tight">
              Orbit
            </span>
          </div>
          <LanguageSelector />
        </header>

        <div className="mb-6">
          <h1 className="font-display text-2xl font-bold tracking-tight">
            {t('auth:welcomeBack')}
          </h1>
        </div>

        <form onSubmit={submit} aria-busy={busy} className="space-y-4">
          <div>
            <label
              htmlFor="login-identifier"
              className="label"
            >
              {t('auth:identifier')}
            </label>
            <div className="relative">
              <Mail
                aria-hidden="true"
                size={18}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                id="login-identifier"
                name="identifier"
                type="text"
                inputMode="text"
                autoComplete="username"
                maxLength={254}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                dir="ltr"
                value={identifier}
                onChange={(event) => {
                  setIdentifier(event.target.value);
                  if (error) setError('');
                }}
                className="field !h-11 !pl-10 text-left"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="label"
            >
              {t('auth:password')}
            </label>
            <div className="relative">
              <Lock
                aria-hidden="true"
                size={18}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                id="login-password"
                name="password"
                autoComplete="current-password"
                type={showPassword ? 'text' : 'password'}
                required
                dir="ltr"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError('');
                }}
                className="field !h-11 !pl-10 !pr-12 text-left"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={passwordToggleLabel}
                aria-pressed={showPassword}
                title={passwordToggleLabel}
                className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:text-text"
              >
                {showPassword ? (
                  <EyeOff size={19} aria-hidden="true" />
                ) : (
                  <Eye size={19} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="banner banner-danger"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-primary !h-11 w-full !text-sm"
          >
            <span>{t(busy ? 'auth:signingIn' : 'auth:signIn')}</span>
            {!busy && <ArrowRight size={17} className="rtl-flip" aria-hidden="true" />}
          </button>
        </form>

        <footer className="mt-6 space-y-3 border-t border-border pt-5 text-center">
          <p className="text-sm text-muted">
            {t('auth:newToOrbit')}{' '}
            <Link
              to={`/register?next=${encodeURIComponent(params.get('next') || '/panel')}`}
              className="font-semibold text-primary hover:underline"
            >
              {t('auth:createAnAccount')}
            </Link>
          </p>
          {!isAnnualCheckout(params.get('next')) && <p className="text-sm text-muted">
            <Link
              to="/pricing"
              className="font-semibold text-text hover:underline"
            >
              {t('auth:viewPlans')}
            </Link>
          </p>}
        </footer>
      </div>
    </main>
  );
}
