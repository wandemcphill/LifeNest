import { useRouter } from 'next/router';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AdminApiError,
  getSafeAdminNextPath,
  requestAdminOtp,
  verifyAdminOtp,
  type GuardedAdminPage,
  useAdminAuth,
} from '../../modules/auth/admin-auth';
import { AdminAlert, AdminButton, AdminField, StatusBadge } from '../../modules/ui/admin-console';

const Login: GuardedAdminPage = () => {
  const router = useRouter();
  const { login, session, loading, error: sessionError } = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpOpen, setOtpOpen] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpStatus, setOtpStatus] = useState<string>();
  const [otpVerified, setOtpVerified] = useState(false);
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const nextPath = useMemo(() => getSafeAdminNextPath(router.query.next), [router.query.next]);
  const sessionMessage = router.query.reason === 'session' ? 'Your session expired. Sign in again.' : undefined;
  const visibleError = error || sessionError || sessionMessage;

  useEffect(() => {
    if (router.isReady && session) {
      void router.replace(nextPath || '/');
    }
  }, [nextPath, router, session]);

  async function onRequestOtp() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError('Enter your operator email before requesting a one-time code.');
      return;
    }
    setRequestingOtp(true);
    setError(undefined);
    setOtpStatus(undefined);
    setOtpVerified(false);
    try {
      const response = await requestAdminOtp(normalizedEmail);
      setOtpOpen(true);
      setOtpStatus(`A verification code was accepted for delivery to ${response.email}.`);
    } catch (caught) {
      setOtpStatus(undefined);
      setError(loginErrorMessage(caught));
    } finally {
      setRequestingOtp(false);
    }
  }

  async function onVerifyOtp() {
    const normalizedEmail = email.trim().toLowerCase();
    const code = otpCode.trim();
    if (!normalizedEmail || !code) {
      setError('Enter both your email and the delivered code to verify.');
      return;
    }
    setVerifyingOtp(true);
    setError(undefined);
    try {
      const response = await verifyAdminOtp(normalizedEmail, code);
      setOtpVerified(response.verified === true);
      setOtpStatus(response.verified === true ? 'One-time code verified.' : 'Code was not verified.');
    } catch (caught) {
      setOtpVerified(false);
      setError(loginErrorMessage(caught));
    } finally {
      setVerifyingOtp(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail || !password) {
      setError('Email and password are required.');
      return;
    }

    setSubmitting(true);
    setError(undefined);

    try {
      await login(normalizedEmail, password);
      await router.replace(nextPath || '/');
    } catch (caught) {
      setPassword('');
      setError(loginErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="ln-auth-shell">
      <aside className="ln-auth-aside">
        <div>
          <div className="ln-brand-link">
            <span className="ln-brand-mark" aria-hidden="true">
              LN
            </span>
            <span>
              <span className="ln-brand-name">LifeNest</span>
              <span className="ln-brand-sub">Clinical &amp; Trust Operations</span>
            </span>
          </div>

          <h2 className="ln-auth-aside-title">Clinical safety, trust governance, and treasury control.</h2>
          <p className="ln-auth-aside-copy">
            Authorized operators manage medical credentialing, pharmacy compliance, escrow oversight, and safety
            escalations from one audited workspace.
          </p>

          <ul className="ln-auth-pillars">
            <li>
              <span className="ln-auth-pillar-dot" aria-hidden="true" />
              <span>Role-scoped access for Administrators and Trust &amp; Safety Moderators</span>
            </li>
            <li>
              <span className="ln-auth-pillar-dot" aria-hidden="true" />
              <span>Fail-closed financial, clinical, and verification audit trail</span>
            </li>
            <li>
              <span className="ln-auth-pillar-dot" aria-hidden="true" />
              <span>Live session tracking with immediate refresh revocation</span>
            </li>
          </ul>
        </div>

        <div style={{ fontSize: 12, color: '#8CA89A' }}>
          LifeNest Health Platform · Restricted Operator Environment
        </div>
      </aside>

      <main className="ln-auth-main">
        <div className="ln-auth-card">
          <div className="ln-auth-mobile-brand">
            <div className="ln-brand-mark" aria-hidden="true">
              LN
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--ln-ink)' }}>LifeNest</div>
              <div style={{ fontSize: 11, color: 'var(--ln-ink-soft)', fontWeight: 600 }}>
                Clinical &amp; Trust Operations
              </div>
            </div>
          </div>
          <div style={{ marginBottom: 22 }}>
            <h1 className="ln-page-title" style={{ fontSize: 24 }}>
              Operator sign in
            </h1>
            <p className="ln-page-desc" style={{ marginTop: 6 }}>
              Use your LifeNest operator credentials to access live clinical and trust consoles.
            </p>
          </div>

          {visibleError ? <AdminAlert tone="error" message={visibleError} /> : null}

          <form onSubmit={onSubmit} style={{ display: 'grid', gap: 14 }}>
            <AdminField label="Work email">
              <input
                className="ln-input"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                inputMode="email"
                placeholder="operator@lifenest.health"
                required
              />
            </AdminField>

            <AdminField label="Password">
              <input
                className="ln-input"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                type="password"
                placeholder="Enter your password"
                required
              />
            </AdminField>

            <div style={{ marginTop: 4 }}>
              <AdminButton
                type="submit"
                variant="primary"
                disabled={submitting || loading}
                style={{ width: '100%', minHeight: 42 }}
              >
                {submitting ? 'Signing in...' : 'Sign in to console'}
              </AdminButton>
            </div>
          </form>

          <div className="ln-otp-box">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ln-ink)' }}>
                  One-time verification code
                </div>
                <div style={{ fontSize: 12, color: 'var(--ln-muted)', marginTop: 2 }}>
                  Optional secondary check when OTP delivery is enabled.
                </div>
              </div>
              {otpVerified ? (
                <StatusBadge status="verified" label="Verified" />
              ) : (
                <AdminButton size="sm" variant="ghost" onClick={() => setOtpOpen((prev) => !prev)}>
                  {otpOpen ? 'Hide' : 'Use code'}
                </AdminButton>
              )}
            </div>

            {otpOpen ? (
              <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <AdminButton
                    size="sm"
                    disabled={requestingOtp || loading}
                    onClick={() => void onRequestOtp()}
                  >
                    {requestingOtp ? 'Requesting...' : 'Send code to email'}
                  </AdminButton>
                </div>

                <AdminField label="Delivered code">
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="ln-input ln-mono"
                      value={otpCode}
                      onChange={(event) => setOtpCode(event.target.value)}
                      autoComplete="one-time-code"
                      placeholder="6-digit code"
                    />
                    <AdminButton
                      size="sm"
                      disabled={verifyingOtp || loading}
                      onClick={() => void onVerifyOtp()}
                    >
                      {verifyingOtp ? 'Checking...' : 'Verify'}
                    </AdminButton>
                  </div>
                </AdminField>

                {otpStatus ? (
                  <p
                    role="status"
                    style={{
                      margin: 0,
                      color: otpVerified ? 'var(--ln-ok-ink)' : 'var(--ln-ink-secondary)',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {otpStatus}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
};

Login.publicRoute = true;

export default Login;

function loginErrorMessage(error: unknown) {
  if (error instanceof AdminApiError && error.status === 401) {
    return 'Invalid email or password.';
  }

  if (error instanceof AdminApiError || error instanceof Error) {
    return error.message;
  }

  return 'Unable to sign in.';
}
