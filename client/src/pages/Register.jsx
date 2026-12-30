import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Eye, EyeOff, Lock, UserRound } from 'lucide-react';
import { useAuth } from '../context/useAuth.js';
import { readAnnualDraft } from '../utils/annualDraft.js';
import { PhoneField } from '../components/PhoneField.jsx';
import { Spinner } from '../components/ui.jsx';
import { loginDestination } from '../utils/navigation.js';
import { isAnnualCheckout } from '../../../shared/annualOffer.js';
import { analytics } from '../analytics/client.js';
import { EVENTS } from '../analytics/events.js';
import { LanguageSelector } from '../i18n/LanguageSelector.jsx';
import logo from '../marketing/assets/orbit-mark.webp';

const inputClass = 'field !h-11 !ps-10';

export default function Register() {
  const { t, i18n } = useTranslation();
  const { loading, user, access, registerDirect } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const registering = useRef(false);
  const next = loginDestination(params.get('next'), access?.eligible);
  const annual = isAnnualCheckout(next);
  const [form, setForm] = useState(() => {
    const draft = annual && readAnnualDraft(new URLSearchParams(next.split('?')[1]).get('plan'));
    return { fullName: draft?.fullName || '', phone: draft?.phone || '', password: '' };
  });
  const afterSignup = annual ? next : '/onboarding?auto=1';
  const arabic = i18n.resolvedLanguage?.startsWith('ar') || i18n.language?.startsWith('ar');
  const toggleLabel = showPassword
    ? t('auth:hidePassword', { defaultValue: arabic ? 'إخفاء كلمة المرور' : 'Hide password' })
    : t('auth:showPassword', { defaultValue: arabic ? 'إظهار كلمة المرور' : 'Show password' });

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    if (error) setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (registering.current) return;
    registering.current = true;
    setBusy(true);
    setError('');
    analytics.track(EVENTS.SIGNUP_STARTED);
    try {
      await registerDirect({ ...form, fullName: form.fullName.trim(), phone: form.phone.trim() });
      try {
        sessionStorage.removeItem('orbit:registration-next');
        if (!annual && params.get('next') && next !== '/panel' && next !== '/access') {
          sessionStorage.setItem('orbit:registration-next', next);
        }
      } catch {
        /* Browser storage is optional. */
      }
      navigate(afterSignup, { replace: true });
    } catch (failure) {
      registering.current = false;
      setError(
        failure?.message ||
          t('auth:registerError', {
            defaultValue: arabic
              ? 'تعذر إنشاء الحساب. حاول مجددًا.'
              : 'Could not create your account. Please try again.',
          }),
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner />;
  if (user) return <Navigate to={registering.current ? afterSignup : next} replace />;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f4f5f6] px-4 py-8 text-text sm:py-12">

      <section className="panel w-full max-w-[420px] p-6 sm:p-8">

        <header className="mb-8 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 rounded-lg">
            <img src={logo} alt="" width="32" height="32" className="h-8 w-8 object-contain" />
            <span className="font-display text-xl font-bold tracking-tight">
              Orbit
            </span>
          </Link>
          <LanguageSelector />
        </header>

        <div className="mb-6">
          <h1 className="font-display text-2xl font-bold tracking-tight">
            {t('auth:createAccount')}
          </h1>
          {annual && <p className="mt-2 text-sm text-muted">{t('checkout:annual.signup')}</p>}
        </div>

        <form onSubmit={submit} aria-busy={busy} className="space-y-4">
          <div>
            <label
              htmlFor="register-name"
              className="label"
            >
              {t('auth:fullName')}
            </label>
            <div className="relative">
              <UserRound
                size={18}
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                id="register-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                minLength={2}
                maxLength={120}
                value={form.fullName}
                onChange={(e) => updateField('fullName', e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
          <PhoneField id="register-phone" value={form.phone} onChange={(e) => updateField('phone', e.target.value)} inputClass={inputClass} disabled={busy} />
          <div>
            <label
              htmlFor="register-password"
              className="label"
            >
              {t('auth:password')}
            </label>
            <div className="relative">
              <Lock
                size={18}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                id="register-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                dir="ltr"
                required
                minLength={12}
                maxLength={200}
                aria-describedby="register-password-hint"
                value={form.password}
                onChange={(e) => updateField('password', e.target.value)}
                className={`${inputClass} !pl-10 !pr-12 text-left`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={toggleLabel}
                aria-pressed={showPassword}
                title={toggleLabel}
                className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:text-text"
              >
                {showPassword ? (
                  <EyeOff size={19} aria-hidden="true" />
                ) : (
                  <Eye size={19} aria-hidden="true" />
                )}
              </button>
            </div>
            <p id="register-password-hint" className="mt-2 text-xs text-muted">
              {t('auth:passwordHint')}
            </p>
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
            <span>{t(busy ? 'auth:creating' : 'auth:createAndContinue')}</span>
            {!busy && <ArrowRight size={17} className="rtl-flip" aria-hidden="true" />}
          </button>
        </form>

        <footer className="mt-6 border-t border-border pt-5 text-center">
          <p className="text-sm text-muted">
            {t('auth:alreadyAccount')}{' '}
            <Link
              to={`/login?next=${encodeURIComponent(next)}`}
              className="font-semibold text-primary hover:underline"
            >
              {t('auth:signIn')}
            </Link>
          </p>
        </footer>
      </section>
    </main>
  );
}
