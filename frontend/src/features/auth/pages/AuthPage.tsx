import React, { useState } from 'react';
import { CalendarBlank, EnvelopeSimple, LockKey, PencilSimpleLine, UserCircle } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuthStore } from '@entities/session/model';
import { identityApi } from '@features/identity/api';
import { tokenStorage } from '@shared/api';
import { Logo } from '@shared/ui';

interface AuthPageProps {
  mode?: string;
}

type RegisterStep = 'account' | 'identity';
type ResetStep = 'request' | 'complete' | 'done';

const USERNAME_PATTERN = /^[a-zA-Z0-9_]*$/;
const getLocalUsername = (value: string) => value.trim().replace(/^@/, '');

const getErrorMessage = (err: any, fallback: string) =>
  err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || fallback;

const AuthPage: React.FC<AuthPageProps> = ({ mode }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { token: resetTokenParam } = useParams();
  const { isAuthenticated, isLoading, isSubmitting, login, setAuth } = useAuthStore();
  const [registerStep, setRegisterStep] = useState<RegisterStep>('account');
  const [resetStep, setResetStep] = useState<ResetStep>('request');
  const [identifier, setIdentifier] = useState('');
  const [credential, setCredential] = useState('');
  const [email, setEmail] = useState('');
  const [birthDate, setBirthDate] = useState('2006-07-05');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryToken, setRecoveryToken] = useState('');
  const [newCredential, setNewCredential] = useState('');
  const [error, setError] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [resendCountdown, setResendCountdown] = useState(0);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const isRegister = mode?.includes('register');
  const isVerify = mode?.includes('verify');
  const isReset = mode?.includes('reset');
  const submitting = isRegister || isVerify || isReset ? localSubmitting : isSubmitting;
  const localUsername = getLocalUsername(identifier);
  const nextUsername = localUsername;
  const redirectTo = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/home';
  const authLanguage = i18n.resolvedLanguage || i18n.language || 'en';

  React.useEffect(() => {
    if (!isRegister) setRegisterStep('account');
    if (!isReset) setResetStep('request');
    setError('');
  }, [isRegister, isReset, mode]);

  React.useEffect(() => {
    if (!isReset) return;
    const params = new URLSearchParams(location.search);
    const tokenFromUrl = resetTokenParam || params.get('token') || params.get('code');
    if (!tokenFromUrl) return;
    setRecoveryToken(tokenFromUrl.trim());
    setResetStep('complete');
  }, [isReset, location.search, resetTokenParam]);

  React.useEffect(() => {
    if (resendCountdown <= 0) return undefined;
    const timer = window.setTimeout(() => setResendCountdown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCountdown]);

  React.useEffect(() => {
    if (!isVerify) return;
    const pendingEmail = localStorage.getItem('pending_verify_email');
    if (pendingEmail && !registeredEmail) setRegisteredEmail(pendingEmail);
  }, [isVerify, registeredEmail]);

  if (!isLoading && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleIdentifierChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value.trim();
    const username = value.replace(/^@/, '');

    if (!USERNAME_PATTERN.test(username)) {
      setError('Only enter username, not email or domain.');
      return;
    }

    setError('');
    setIdentifier(username);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    try {
      if (isRegister && registerStep === 'account') {
        if (!email.trim() || !credential.trim() || !birthDate) {
          setError(t('auth.errors.account_required'));
          return;
        }
        setRegisterStep('identity');
        return;
      }

      if (isRegister) {
        if (!nextUsername || nextUsername.length < 3) {
          setError(t('auth.errors.username_required'));
          return;
        }

        setLocalSubmitting(true);
        await identityApi.establish({
          username: nextUsername,
          email: email.trim(),
          fullName: nextUsername,
          credential,
          language: authLanguage,
        });

        const nextEmail = email.trim();
        localStorage.setItem('pending_verify_email', nextEmail);
        setRegisteredEmail(nextEmail);
        setVerificationCode('');
        setResendCountdown(60);
        navigate('/flow/verify', { replace: true });
        return;
      }

      const loginIdentifier = localUsername;
      if (!loginIdentifier || loginIdentifier.length < 3 || !USERNAME_PATTERN.test(loginIdentifier) || !credential.trim()) {
        setError(t('auth.errors.login_required'));
        return;
      }

      await login(loginIdentifier, credential);
      navigate(redirectTo, { replace: true });
    } catch (err: any) {
      setError(getErrorMessage(err, t(isRegister ? 'auth.errors.register_failed' : 'auth.errors.login_failed')));
    } finally {
      setLocalSubmitting(false);
    }
  };

  const handleVerify = async () => {
    setError('');

    try {
      setLocalSubmitting(true);
      const response = await identityApi.verify(registeredEmail, verificationCode, authLanguage);
      const data = response?.data;
      const accessToken = data?.tokens?.accessToken || data?.token;
      const refreshToken = data?.tokens?.refreshToken;

      if (data?.user && accessToken) {
        tokenStorage.setTokens(accessToken, refreshToken);
        setAuth({
          user: data.user,
          token: accessToken,
          isAuthenticated: true,
          isLoading: false,
        });
      }

      localStorage.removeItem('pending_verify_email');
      navigate('/home', { replace: true });
    } catch (err: any) {
      setError(getErrorMessage(err, t('auth.errors.invalid_verification_code')));
    } finally {
      setLocalSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!registeredEmail || resendCountdown > 0) return;
    setError('');

    try {
      setLocalSubmitting(true);
      await identityApi.resendVerification(registeredEmail, authLanguage);
      setResendCountdown(60);
    } catch (err: any) {
      setError(getErrorMessage(err, t('auth.errors.resend_failed')));
    } finally {
      setLocalSubmitting(false);
    }
  };

  const handleRecover = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!recoveryEmail.trim()) {
      setError(t('auth.errors.recovery_email_required'));
      return;
    }

    try {
      setLocalSubmitting(true);
      await identityApi.recover(recoveryEmail.trim(), authLanguage);
      setResetStep('complete');
    } catch (err: any) {
      setError(getErrorMessage(err, t('auth.errors.recovery_failed')));
    } finally {
      setLocalSubmitting(false);
    }
  };

  const handleCompleteRecovery = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (recoveryToken.trim().length < 6 || newCredential.trim().length < 8) {
      setError(t('auth.errors.recovery_validation'));
      return;
    }

    try {
      setLocalSubmitting(true);
      await identityApi.completeRecovery(recoveryToken.trim(), newCredential);
      setCredential('');
      setNewCredential('');
      setRecoveryToken('');
      setResetStep('done');
    } catch (err: any) {
      setError(getErrorMessage(err, t('auth.errors.reset_failed')));
    } finally {
      setLocalSubmitting(false);
    }
  };

  const inputBase =
    'h-full min-w-0 flex-1 border-0 bg-transparent text-[16px] font-medium text-black outline-none placeholder:text-[#667085] focus:outline-none focus:ring-0';
  const inputShell = 'flex h-12 items-center rounded-[12px] bg-[#eff3f4] px-4 transition-colors hover:bg-[#e8edf0]';

  const renderError = () =>
    error ? (
      <div className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-semibold text-red-600">
        {error}
      </div>
    ) : null;

  const renderIdentityFields = () => (
    <label className="block">
      <span className="mb-2 block text-[14px] font-bold text-[#344054]">{t('auth.username')}</span>
      <div className="overflow-hidden rounded-[12px] bg-[#eff3f4]">
        <div className="flex h-12 min-w-0 items-center px-4">
          <UserCircle size={20} className="mr-3 shrink-0 text-[#667085]" />
          <span className="text-[15px] text-[#667085]">@</span>
          <input
            className={`${inputBase} px-2`}
            placeholder={t('auth.placeholders.username_slug')}
            type="text"
            value={identifier}
            onChange={handleIdentifierChange}
          />
        </div>
      </div>
    </label>
  );

  const stepLabel = isVerify
    ? t('auth.steps.verify')
    : isReset
      ? resetStep === 'complete'
        ? t('auth.steps.reset_complete')
        : t('auth.steps.recovery')
      : isRegister
        ? registerStep === 'account'
          ? t('auth.steps.register_account')
          : t('auth.steps.register_identity')
        : t('auth.login');

  const title = isVerify
    ? t('auth.titles.verify_email')
    : isReset
      ? resetStep === 'done'
        ? t('auth.titles.password_changed')
        : resetStep === 'complete'
          ? t('auth.titles.new_password')
          : t('auth.titles.forgot_password')
      : isRegister
        ? registerStep === 'account'
          ? t('auth.titles.account')
          : t('auth.titles.identity')
        : t('auth.titles.welcome_back');

  const contextLabel = isReset
    ? t('auth.context.recover')
    : isRegister
      ? t('auth.context.create')
      : isVerify
        ? t('auth.context.verify')
        : t('auth.context.login');

  const renderResetForm = () => {
    if (resetStep === 'done') {
      return (
        <div className="space-y-5">
          <p className="text-[14px] leading-relaxed text-[#536471]">{t('auth.reset_done_desc')}</p>
          <button
            type="button"
            onClick={() => navigate('/flow/login')}
            className="h-12 w-full rounded-full bg-black px-8 text-[15px] font-bold text-white transition-colors hover:bg-[#2f3336]"
          >
            {t('auth.return_to_login')}
          </button>
        </div>
      );
    }

    if (resetStep === 'complete') {
      return (
        <form className="space-y-4" onSubmit={handleCompleteRecovery}>
          <label className="block">
            <span className="mb-2 block text-[14px] font-bold text-[#344054]">{t('auth.recovery_code')}</span>
            <div className={inputShell}>
              <input
                className={inputBase}
                placeholder="000000"
                value={recoveryToken}
                maxLength={12}
                onChange={(event) => setRecoveryToken(event.target.value)}
              />
            </div>
          </label>

          <label className="block">
            <span className="mb-2 block text-[14px] font-bold text-[#344054]">{t('auth.new_password_label')}</span>
            <div className={inputShell}>
              <LockKey size={20} className="mr-3 shrink-0 text-[#667085]" />
              <input
                className={inputBase}
                placeholder={t('auth.placeholders.password_min')}
                type="password"
                value={newCredential}
                onChange={(event) => setNewCredential(event.target.value)}
              />
            </div>
          </label>

          {renderError()}

          <div className="flex items-center justify-between gap-4 pt-5">
            <button
              type="button"
              onClick={() => {
                setError('');
                setResetStep('request');
              }}
              className="h-12 rounded-full bg-[#eff3f4] px-7 text-[15px] font-bold text-[#344054] transition-colors hover:bg-[#e5eaee]"
            >
              {t('auth.back')}
            </button>
            <button
              className="h-12 rounded-full bg-black px-8 text-[15px] font-bold text-white transition-colors hover:bg-[#2f3336] disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              {submitting ? t('auth.status.processing') : t('auth.reset_password_now')}
            </button>
          </div>
        </form>
      );
    }

    return (
      <form className="space-y-4" onSubmit={handleRecover}>
        <label className="block">
          <span className="mb-2 block text-[14px] font-bold text-[#344054]">{t('auth.email')}</span>
          <div className={inputShell}>
            <EnvelopeSimple size={20} className="mr-3 shrink-0 text-[#667085]" />
            <input
              className={inputBase}
              placeholder={t('auth.placeholders.recovery_email')}
              type="email"
              value={recoveryEmail}
              onChange={(event) => setRecoveryEmail(event.target.value)}
            />
          </div>
        </label>

        {renderError()}

        <div className="flex items-center justify-between gap-4 pt-5">
          <button
            type="button"
            onClick={() => navigate('/flow/login')}
            className="h-12 rounded-full bg-[#eff3f4] px-7 text-[15px] font-bold text-[#344054] transition-colors hover:bg-[#e5eaee]"
          >
            {t('auth.back')}
          </button>
          <button
            className="h-12 rounded-full bg-black px-8 text-[15px] font-bold text-white transition-colors hover:bg-[#2f3336] disabled:opacity-60"
            disabled={submitting}
            type="submit"
          >
            {submitting ? t('auth.status.sending') : t('auth.send_code')}
          </button>
        </div>
      </form>
    );
  };

  return (
    <div className="min-h-screen pb-14 text-black">
      <main className="flex min-h-[calc(100vh-56px)] items-center justify-center px-6 py-10">
        <div className="grid w-full max-w-[980px] overflow-hidden rounded-[28px] bg-white shadow-[0_0_0_1px_rgba(15,23,42,0.06)] lg:grid-cols-[minmax(0,430px)_minmax(380px,1fr)]">
          <aside className="flex items-center justify-center border-b border-[#eff3f4] px-8 py-10 lg:border-b-0 lg:border-r lg:px-12 lg:py-12">
            <div className="w-full max-w-[360px]">
              <Logo size={82} color="#000000" className="mb-7" />
              <h1 className="max-w-[390px] text-[40px] font-black leading-[1.04] tracking-normal sm:text-[52px]">
                {t('auth.brand_title')}
              </h1>
              <p className="mt-5 max-w-[360px] text-[17px] font-semibold leading-7 text-[#536471]">
                {t('auth.brand_desc')}
              </p>
            </div>
          </aside>

          <section className="flex items-center justify-center px-8 py-10 lg:px-12 lg:py-12">
            <div className="w-full max-w-[420px]">
              <div className="mb-7">
                <p className="mb-2 text-[14px] font-bold text-[#536471]">{stepLabel}</p>
                <h2 className="text-[32px] font-black leading-tight tracking-normal text-black">{title}</h2>
              </div>

              <div className="mb-5 flex items-center gap-1 text-[14px] text-[#536471]">
                <span>{contextLabel}</span>
                <span className="font-bold text-black">Arteo Social</span>
                {!isVerify && !isReset && <PencilSimpleLine size={14} className="text-[#536471]" />}
              </div>

              {isReset ? (
                renderResetForm()
              ) : isVerify ? (
                registeredEmail ? (
                  <div className="space-y-5">
                    <div className="rounded-[16px] bg-[#eff3f4] px-4 py-4">
                      <p className="text-[13px] font-semibold text-[#536471]">{t('auth.verification_sent_to')}</p>
                      <p className="mt-1 break-all text-[15px] font-bold text-black">{registeredEmail}</p>
                    </div>

                    <label className="block">
                      <span className="mb-2 block text-[14px] font-bold text-[#344054]">{t('auth.verification_label')}</span>
                      <div className="flex h-14 items-center rounded-[14px] bg-[#eff3f4] px-4 transition-colors hover:bg-[#e8edf0]">
                        <input
                          className="h-full w-full border-0 bg-transparent text-center text-[22px] font-black tracking-[0.24em] text-black outline-none placeholder:text-[#98a2b3] focus:outline-none focus:ring-0"
                          placeholder="000000"
                          inputMode="numeric"
                          maxLength={6}
                          value={verificationCode}
                          onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                          autoFocus
                        />
                      </div>
                    </label>

                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-semibold text-[#536471]">{t('auth.didnt_receive_code')}</span>
                      <button
                        type="button"
                        onClick={handleResend}
                        disabled={resendCountdown > 0 || localSubmitting}
                        className="font-bold text-black disabled:text-[#98a2b3]"
                      >
                        {resendCountdown > 0
                          ? t('auth.resend_code_countdown', { count: resendCountdown })
                          : t('auth.resend_code')}
                      </button>
                    </div>

                    {renderError()}

                    <div className="flex items-center justify-between gap-4 pt-4">
                      <button
                        type="button"
                        onClick={() => navigate('/flow/register')}
                        className="h-12 rounded-full bg-[#eff3f4] px-7 text-[15px] font-bold text-[#344054] transition-colors hover:bg-[#e5eaee]"
                      >
                        {t('auth.back')}
                      </button>
                      <button
                        type="button"
                        disabled={verificationCode.length !== 6 || localSubmitting}
                        onClick={handleVerify}
                        className="h-12 rounded-full bg-black px-8 text-[15px] font-bold text-white transition-colors hover:bg-[#2f3336] disabled:opacity-60"
                      >
                        {localSubmitting ? t('auth.status.verifying') : t('auth.verify_now')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <p className="text-[14px] leading-relaxed text-[#536471]">{t('auth.no_pending_verification')}</p>
                    <button
                      className="h-12 rounded-full bg-black px-6 text-[15px] font-bold text-white"
                      onClick={() => navigate('/flow/register')}
                      type="button"
                    >
                      {t('auth.return_to_register')}
                    </button>
                  </div>
                )
              ) : (
                <form className="space-y-4" onSubmit={handleSubmit}>
                  {!isRegister && renderIdentityFields()}

                  {isRegister && registerStep === 'account' && (
                    <>
                      <label className="block">
                        <span className="mb-2 block text-[14px] font-bold text-[#344054]">{t('auth.email')}</span>
                        <div className={inputShell}>
                          <EnvelopeSimple size={20} className="mr-3 shrink-0 text-[#667085]" />
                          <input
                            className={inputBase}
                            placeholder={t('auth.placeholders.email')}
                            type="email"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                          />
                        </div>
                      </label>

                      <label className="block">
                        <span className="mb-2 block text-[14px] font-bold text-[#344054]">{t('auth.password')}</span>
                        <div className={inputShell}>
                          <LockKey size={20} className="mr-3 shrink-0 text-[#667085]" />
                          <input
                            className={inputBase}
                            placeholder={t('auth.placeholders.create_password')}
                            type="password"
                            value={credential}
                            onChange={(event) => setCredential(event.target.value)}
                          />
                        </div>
                      </label>

                      <label className="block">
                        <span className="mb-2 block text-[14px] font-bold text-[#344054]">{t('auth.birth_date')}</span>
                        <div className={inputShell}>
                          <CalendarBlank size={20} className="mr-3 shrink-0 text-[#667085]" />
                          <input
                            className={`${inputBase} text-black`}
                            type="date"
                            value={birthDate}
                            onChange={(event) => setBirthDate(event.target.value)}
                          />
                        </div>
                      </label>
                    </>
                  )}

                  {isRegister && registerStep === 'identity' && (
                    <>
                      {renderIdentityFields()}
                      <div className="rounded-[12px] border border-[#eff3f4] bg-white px-4 py-3 text-[13px] text-[#536471]">
                        {t('auth.email')}: <span className="font-semibold text-black">{email}</span>
                      </div>
                    </>
                  )}

                  {!isRegister && (
                    <>
                      <label className="block">
                        <span className="mb-2 block text-[14px] font-bold text-[#344054]">{t('auth.password')}</span>
                        <div className={inputShell}>
                          <LockKey size={20} className="mr-3 shrink-0 text-[#667085]" />
                          <input
                            className={inputBase}
                            placeholder={t('auth.placeholders.password')}
                            type="password"
                            value={credential}
                            onChange={(event) => setCredential(event.target.value)}
                          />
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => navigate('/flow/reset')}
                        className="text-[13px] font-bold text-[#536471] transition-colors hover:text-black"
                      >
                        {t('auth.forgot_password')}
                      </button>
                    </>
                  )}

                  {renderError()}

                  {isRegister && registerStep === 'account' && (
                    <p className="text-[13px] leading-relaxed text-[#536471]">
                      {t('auth.terms_prefix')}{' '}
                      <span className="font-semibold text-black">{t('auth.terms_link')}</span>{' '}
                      {t('auth.terms_and')}{' '}
                      <span className="font-semibold text-black">{t('auth.privacy_link')}</span>.
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-4 pt-5">
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        if (isRegister && registerStep === 'identity') {
                          setRegisterStep('account');
                          return;
                        }
                        navigate(isRegister ? '/flow/login' : '/flow/register');
                      }}
                      className="h-12 rounded-full bg-[#eff3f4] px-7 text-[15px] font-bold text-[#344054] transition-colors hover:bg-[#e5eaee]"
                    >
                      {isRegister ? t('auth.back') : t('auth.register')}
                    </button>
                    <button
                      className="h-12 rounded-full bg-black px-8 text-[15px] font-bold text-white transition-colors hover:bg-[#2f3336] disabled:opacity-60"
                      disabled={submitting}
                      type="submit"
                    >
                      {submitting
                        ? t('auth.status.processing')
                        : isRegister && registerStep === 'identity'
                          ? t('auth.create_account')
                          : isRegister
                            ? t('auth.next')
                            : t('auth.login')}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer className="absolute inset-x-0 bottom-0 flex h-14 items-center justify-center border-t border-[#eff3f4] px-4 text-[12px] font-medium text-[#536471]">
        <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
          {[
            ['about', '/about'],
            ['privacy', '/privacy'],
            ['terms', '/terms'],
            ['help', '/help'],
            ['developers', '/developers'],
            ['status', '/status']
          ].map(([key, href]) => (
            <Link to={href} className="hover:text-black" key={key}>
              {t(`footer.${key}`)}
            </Link>
          ))}
          <span>{t('footer.copyright')}</span>
        </nav>
      </footer>
    </div>
  );
};

export default AuthPage;
