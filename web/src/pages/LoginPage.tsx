/**
 * LoginPage · passwordless OTP in two steps.
 *   1. Email  -> requestOtp  -> Supabase sends a 6-digit code
 *   2. Code   -> verifyOtp   -> session created, redirect to /dashboard
 * If already signed in, bounce straight to /dashboard.
 */

import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Button, Field } from '../components/ui';
import './LoginPage.css';

type Step = 'email' | 'code';

// Only ever a same-origin, in-app path (e.g. "/delete-account") · never an
// absolute/external URL, so an attacker can't turn ?next= into an open redirect.
const isSafeNext = (value: string | null): value is string =>
  !!value && value.startsWith('/') && !value.startsWith('//');

const LoginPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { session, requestOtp, verifyOtp } = useAuth();

  const nextParam = searchParams.get('next');
  const redirectTo = isSafeNext(nextParam) ? nextParam : '/dashboard';
  const isAccountFlow = redirectTo !== '/dashboard';

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (session) navigate(redirectTo, { replace: true });
  }, [session, navigate, redirectTo]);

  const handleRequest = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const res = await requestOtp(email);
    setSubmitting(false);
    if (res.success) {
      setStep('code');
    } else {
      setError(res.error || 'Обиди се повторно за малку.');
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const res = await verifyOtp(email, code);
    setSubmitting(false);
    if (res.success) {
      navigate(redirectTo, { replace: true });
    } else {
      setError(res.error || 'Неточен или истечен код.');
    }
  };

  return (
    <div className="login">
      <div className="login__card">
        <div className="login__brand">
          <span className="login__brand-mark">D</span>
          <span className="login__brand-word">Dragon</span>
        </div>

        {step === 'email' ? (
          <>
            <div className="login__head">
              <h1 className="login__title">{isAccountFlow ? 'Најава на сметка' : 'Тренерски панел'}</h1>
              <p className="login__subtitle">
                Внеси ја твојата е-пошта за да добиеш код за најава.
              </p>
            </div>
            <form className="login__form" onSubmit={handleRequest}>
              <Field
                label="Е-пошта"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="trener@dragon.mk"
                autoComplete="email"
                autoFocus
                required
                error={error || undefined}
              />
              <Button type="submit" size="lg" block disabled={submitting || !email}>
                {submitting ? 'Се испраќа…' : 'Испрати код'}
              </Button>
            </form>
          </>
        ) : (
          <>
            <div className="login__head">
              <div className="login__code-icon">
                <MailCheck size={22} />
              </div>
              <h1 className="login__title">Внеси го кодот</h1>
              <p className="login__subtitle">
                {isAccountFlow
                  ? <>Ако <strong>{email}</strong> е регистрирана сметка, испративме 6-цифрен код.</>
                  : <>Ако <strong>{email}</strong> е тренерска сметка, испративме 6-цифрен код.</>}
              </p>
            </div>
            <form className="login__form" onSubmit={handleVerify}>
              <Field
                label="Код за верификација"
                inputMode="numeric"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                autoComplete="one-time-code"
                autoFocus
                required
                error={error || undefined}
              />
              <Button type="submit" size="lg" block disabled={submitting || code.length < 6}>
                {submitting ? 'Се проверува…' : 'Најави се'}
              </Button>
              <button
                type="button"
                className="login__back"
                onClick={() => {
                  setStep('email');
                  setCode('');
                  setError('');
                }}
              >
                <ArrowLeft size={15} />
                Промени е-пошта
              </button>
            </form>
          </>
        )}
      </div>
      <p className="login__foot">{isAccountFlow ? 'Најава со е-поштата на твојата сметка' : 'Пристап само за тренери'}</p>
    </div>
  );
};

export default LoginPage;
