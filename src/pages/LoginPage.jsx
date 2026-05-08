import { useState } from 'react';
import { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_PHONE } from '../constants/config';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const PASS_OVERRIDE_KEY = 'svl_password_override';

function getActivePassword() {
  return localStorage.getItem(PASS_OVERRIDE_KEY) || ADMIN_PASSWORD;
}

function normalizePhone(p) {
  return p.replace(/[\s\-\+()]/g, '').replace(/^91/, '');
}

// ─── Shared input style ───────────────────────────────────────────────────────
function Field({ id, label, type = 'text', value, onChange, placeholder, autoFocus }) {
  const [focused, setFocused] = useState(false);
  return (
    <div>
      <label style={{
        display: 'block', fontFamily: 'var(--font-mono)', fontSize: 10,
        fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-500)', marginBottom: 6,
      }}>{label}</label>
      <input
        id={id} type={type} value={value} onChange={onChange}
        placeholder={placeholder} autoFocus={autoFocus}
        style={{
          width: '100%', padding: '11px 14px', boxSizing: 'border-box',
          border: `1.5px solid ${focused ? 'var(--black)' : 'var(--gray-200)'}`,
          borderRadius: 8, fontSize: 14, fontFamily: 'inherit',
          outline: 'none', transition: 'border-color 0.15s',
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </div>
  );
}

// ─── Reset Password Modal ──────────────────────────────────────────────────────
function ResetModal({ onClose, onSuccess }) {
  const [method,    setMethod]    = useState('password'); // 'password' | 'mobile'
  const [step,      setStep]      = useState('verify');   // 'verify' | 'newpass'
  const [input,     setInput]     = useState('');
  const [newPass,   setNewPass]   = useState('');
  const [confirmP,  setConfirmP]  = useState('');
  const [showNew,   setShowNew]   = useState(false);
  const [error,     setError]     = useState('');
  const [success,   setSuccess]   = useState('');

  const handleVerify = () => {
    setError('');
    if (method === 'password') {
      if (input === getActivePassword()) {
        setStep('newpass');
      } else {
        setError('Current password is incorrect.');
      }
    } else {
      const entered = normalizePhone(input);
      const stored  = normalizePhone(ADMIN_PHONE);
      if (entered === stored) {
        setStep('newpass');
      } else {
        setError('Mobile number does not match the registered number.');
      }
    }
  };

  const handleSetPassword = () => {
    setError('');
    if (newPass.length < 6) { setError('New password must be at least 6 characters.'); return; }
    if (newPass !== confirmP) { setError('Passwords do not match.'); return; }
    localStorage.setItem(PASS_OVERRIDE_KEY, newPass);
    setSuccess('Password updated successfully!');
    setTimeout(() => { onSuccess(); onClose(); }, 1400);
  };

  const tabStyle = (active) => ({
    flex: 1, padding: '10px', border: 'none',
    borderBottom: `2px solid ${active ? 'var(--black)' : 'transparent'}`,
    background: 'none', fontFamily: 'var(--font-mono)', fontSize: 11,
    fontWeight: active ? 700 : 500, color: active ? 'var(--black)' : 'var(--gray-400)',
    cursor: 'pointer', letterSpacing: '0.5px', transition: 'all 0.15s',
  });

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 100,
      background: 'rgba(0,0,0,0.6)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 24,
      animation: 'svl-fadein 0.2s ease',
    }}>
      <div style={{
        background: 'var(--white)', borderRadius: 16, width: '100%', maxWidth: 400,
        overflow: 'hidden', boxShadow: '0 24px 60px rgba(0,0,0,0.4)',
      }}>
        {/* Header */}
        <div style={{ padding: '20px 24px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <p style={{ fontSize: 18, fontWeight: 700 }}>
              {step === 'verify' ? 'Reset Password' : 'Set New Password'}
            </p>
            <p style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2 }}>
              {step === 'verify' ? 'Verify your identity first' : 'Choose a strong new password'}
            </p>
          </div>
          <button onClick={onClose} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            fontSize: 20, color: 'var(--gray-400)', lineHeight: 1,
          }}>✕</button>
        </div>

        <div style={{ padding: '20px 24px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>

          {step === 'verify' && (
            <>
              {/* Method tabs */}
              <div style={{ display: 'flex', borderBottom: '1px solid var(--gray-100)', marginBottom: 4 }}>
                <button style={tabStyle(method === 'password')} onClick={() => { setMethod('password'); setInput(''); setError(''); }}>
                  🔑 CURRENT PASSWORD
                </button>
                <button style={tabStyle(method === 'mobile')} onClick={() => { setMethod('mobile'); setInput(''); setError(''); }}>
                  📱 MOBILE NUMBER
                </button>
              </div>

              {method === 'password' ? (
                <Field
                  id="reset-current-pass"
                  label="ENTER YOUR CURRENT PASSWORD"
                  type="password"
                  value={input}
                  onChange={e => { setInput(e.target.value); setError(''); }}
                  placeholder="Current password"
                  autoFocus
                />
              ) : (
                <div>
                  <Field
                    id="reset-phone"
                    label="ENTER REGISTERED MOBILE NUMBER"
                    type="tel"
                    value={input}
                    onChange={e => { setInput(e.target.value); setError(''); }}
                    placeholder="+91 94488 28737"
                    autoFocus
                  />
                  <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--gray-400)', marginTop: 6 }}>
                    Enter the mobile number registered with this account.
                  </p>
                </div>
              )}

              {error && (
                <div style={{ padding: '10px 12px', background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 8, fontFamily: 'var(--font-mono)', fontSize: 11, color: '#c53030', fontWeight: 700 }}>
                  ⚠ {error}
                </div>
              )}

              <button
                id="reset-verify-btn"
                className="btn btn-primary"
                style={{ width: '100%', padding: '12px' }}
                onClick={handleVerify}
              >
                VERIFY IDENTITY →
              </button>
            </>
          )}

          {step === 'newpass' && (
            <>
              <div style={{ padding: '10px 12px', background: '#f0fff4', border: '1px solid #9ae6b4', borderRadius: 8 }}>
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: '#276749', fontWeight: 700 }}>✓ Identity verified — set your new password</p>
              </div>

              <div style={{ position: 'relative' }}>
                <Field
                  id="reset-new-pass"
                  label="NEW PASSWORD"
                  type={showNew ? 'text' : 'password'}
                  value={newPass}
                  onChange={e => { setNewPass(e.target.value); setError(''); }}
                  placeholder="Min. 6 characters"
                  autoFocus
                />
                <button type="button" onClick={() => setShowNew(s => !s)} style={{
                  position: 'absolute', right: 12, bottom: 11,
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--gray-400)', fontSize: 14,
                }}>
                  {showNew ? '🙈' : '👁'}
                </button>
              </div>

              <Field
                id="reset-confirm-pass"
                label="CONFIRM NEW PASSWORD"
                type="password"
                value={confirmP}
                onChange={e => { setConfirmP(e.target.value); setError(''); }}
                placeholder="Re-enter new password"
              />

              {error && (
                <div style={{ padding: '10px 12px', background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 8, fontFamily: 'var(--font-mono)', fontSize: 11, color: '#c53030', fontWeight: 700 }}>
                  ⚠ {error}
                </div>
              )}
              {success && (
                <div style={{ padding: '10px 12px', background: '#f0fff4', border: '1px solid #9ae6b4', borderRadius: 8, fontFamily: 'var(--font-mono)', fontSize: 11, color: '#276749', fontWeight: 700 }}>
                  ✓ {success}
                </div>
              )}

              <div style={{ display: 'flex', gap: 10 }}>
                <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => { setStep('verify'); setNewPass(''); setConfirmP(''); setError(''); }}>
                  ← BACK
                </button>
                <button id="reset-save-btn" className="btn btn-primary" style={{ flex: 2, padding: '12px' }} onClick={handleSetPassword}>
                  SAVE NEW PASSWORD ✓
                </button>
              </div>
            </>
          )}

        </div>
      </div>
    </div>
  );
}

// ─── Main Login Page ──────────────────────────────────────────────────────────
export default function LoginPage({ onLogin }) {
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);
  const [shake,    setShake]    = useState(false);
  const [showReset, setShowReset] = useState(false);

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    await new Promise(r => setTimeout(r, 600));

    const emailOk    = email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
    const passwordOk = password === getActivePassword();

    if (emailOk && passwordOk) {
      sessionStorage.setItem('svl_auth', 'true');
      onLogin();
    } else {
      setLoading(false);
      setError(!emailOk ? 'Email address not recognised.' : 'Incorrect password.');
      triggerShake();
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--black)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'Inter, sans-serif', padding: 24,
    }}>

      {/* Background grid */}
      <div style={{
        position: 'fixed', inset: 0, zIndex: 0,
        backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.04) 1px, transparent 1px)',
        backgroundSize: '28px 28px', pointerEvents: 'none',
      }} />

      {/* Reset modal */}
      {showReset && (
        <ResetModal
          onClose={() => setShowReset(false)}
          onSuccess={() => setShowReset(false)}
        />
      )}

      <div
        style={{
          position: 'relative', zIndex: 1,
          width: '100%', maxWidth: 420,
          background: 'var(--white)', borderRadius: 16, overflow: 'hidden',
          boxShadow: '0 32px 80px rgba(0,0,0,0.6)',
          animation: shake ? 'svl-shake 0.5s ease' : 'svl-fadein 0.4s ease',
        }}
      >
        {/* Brand bar */}
        <div style={{ background: 'var(--black)', padding: '32px 36px 28px', textAlign: 'center' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            background: 'white', borderRadius: 12, padding: '8px 14px', marginBottom: 16,
          }}>
            <img src="./svl-logo.jpeg" alt="SVL Traders" style={{ height: 40, width: 'auto', display: 'block' }} />
          </div>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 18, fontWeight: 700, letterSpacing: '2px', color: 'var(--white)', marginBottom: 4 }}>
            SVL TRADERS
          </p>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '1.5px', color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase' }}>
            FLOWERS AND FRUITS · CHIKKABALLAPUR
          </p>
        </div>

        {/* Form */}
        <div style={{ padding: '32px 36px 36px' }}>
          <p style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>Welcome back</p>
          <p style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 28 }}>Sign in to access the billing system</p>

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Field
              id="login-email" label="EMAIL ADDRESS" type="email"
              value={email} onChange={e => { setEmail(e.target.value); setError(''); }}
              placeholder="your@email.com" autoFocus
            />

            <div>
              <div style={{ position: 'relative' }}>
                <Field
                  id="login-password" label="PASSWORD"
                  type={showPass ? 'text' : 'password'}
                  value={password} onChange={e => { setPassword(e.target.value); setError(''); }}
                  placeholder="••••••••"
                />
                <button type="button" onClick={() => setShowPass(s => !s)} style={{
                  position: 'absolute', right: 12, bottom: 11,
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--gray-400)', fontSize: 14,
                }}>
                  {showPass ? '🙈' : '👁'}
                </button>
              </div>
              {/* Forgot password link */}
              <button
                type="button"
                id="forgot-password-btn"
                onClick={() => setShowReset(true)}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  fontFamily: 'var(--font-mono)', fontSize: 10,
                  color: 'var(--gray-400)', marginTop: 6, padding: 0,
                  letterSpacing: '0.3px', textDecoration: 'underline',
                  textDecorationColor: 'var(--gray-300)',
                }}
              >
                Forgot password?
              </button>
            </div>

            {error && (
              <div style={{ padding: '10px 14px', background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 8, fontFamily: 'var(--font-mono)', fontSize: 11, color: '#c53030', fontWeight: 700 }}>
                ⚠ {error}
              </div>
            )}

            <button
              id="login-submit-btn" type="submit" disabled={loading}
              style={{
                width: '100%', padding: '13px',
                background: loading ? 'var(--gray-300)' : 'var(--black)',
                color: 'var(--white)', border: 'none', borderRadius: 8,
                fontSize: 13, fontFamily: 'var(--font-mono)', fontWeight: 700,
                letterSpacing: '1px', cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'opacity 0.15s', marginTop: 4,
              }}
            >
              {loading ? 'SIGNING IN...' : 'SIGN IN →'}
            </button>
          </form>

          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--gray-400)', textAlign: 'center', marginTop: 24, letterSpacing: '0.5px' }}>
            SVL Traders Billing System · Authorised Access Only
          </p>
        </div>
      </div>

      <style>{`
        @keyframes svl-fadein {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes svl-shake {
          0%, 100% { transform: translateX(0); }
          20%       { transform: translateX(-8px); }
          40%       { transform: translateX(8px); }
          60%       { transform: translateX(-6px); }
          80%       { transform: translateX(6px); }
        }
      `}</style>
    </div>
  );
}
