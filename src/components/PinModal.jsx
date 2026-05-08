import { useState, useEffect } from 'react';
import { OWNER_PIN } from '../constants/config';

export default function PinModal({ onSuccess, onCancel, title = 'OWNER PIN REQUIRED' }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [shake, setShake] = useState(false);

  const enter = (digit) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError(false);
    if (next.length === 4) {
      if (next === OWNER_PIN) {
        setTimeout(onSuccess, 120);
      } else {
        setShake(true);
        setError(true);
        setTimeout(() => { setPin(''); setShake(false); }, 500);
      }
    }
  };

  const del = () => { setPin(p => p.slice(0, -1)); setError(false); };

  // ── Keyboard support ──────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      if (e.key >= '0' && e.key <= '9') enter(e.key);
      else if (e.key === 'Backspace') del();
      else if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]); // re-bind when pin changes so `enter` closure is fresh

  const pad = [1,2,3,4,5,6,7,8,9,'','0','⌫'];

  return (
    <div className="overlay overlay-center" onClick={onCancel}>
      <div
        className="dialog"
        onClick={e => e.stopPropagation()}
        style={{ animation: shake ? 'shake 0.4s ease' : undefined }}
      >
        <style>{`
          @keyframes shake {
            0%,100%{transform:translateX(0)}
            20%,60%{transform:translateX(-8px)}
            40%,80%{transform:translateX(8px)}
          }
        `}</style>

        <p className="page-title" style={{ marginBottom: 20 }}>{title}</p>

        {/* PIN dots */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginBottom: 24 }}>
          {[0,1,2,3].map(i => (
            <div key={i} style={{
              width: 14, height: 14, borderRadius: '50%',
              background: i < pin.length ? (error ? '#000' : '#000') : 'transparent',
              border: `2px solid ${error ? '#000' : '#999'}`,
              transition: 'background 0.1s',
            }} />
          ))}
        </div>

        {error && (
          <p style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '1px', color: '#000', marginBottom: 16 }}>
            INCORRECT PIN
          </p>
        )}

        {/* Number pad */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
          {pad.map((d, i) => {
            if (d === '') return <div key={i} />;
            return (
              <button
                key={i}
                id={`pin-key-${d}`}
                onClick={() => d === '⌫' ? del() : enter(String(d))}
                style={{
                  height: 52, border: 'var(--border)', borderRadius: 'var(--radius)',
                  background: d === '⌫' ? 'var(--gray-100)' : 'var(--white)',
                  fontSize: d === '⌫' ? 18 : 20, fontWeight: 700,
                  fontFamily: 'var(--font-mono)', cursor: 'pointer',
                  transition: 'background 0.1s',
                }}
                onMouseOver={e => e.currentTarget.style.background = 'var(--gray-100)'}
                onMouseOut={e => e.currentTarget.style.background = d === '⌫' ? 'var(--gray-100)' : 'var(--white)'}
              >
                {d}
              </button>
            );
          })}
        </div>

        <button
          id="pin-cancel"
          className="btn btn-ghost btn-full"
          style={{ marginTop: 16 }}
          onClick={onCancel}
        >
          CANCEL
        </button>
      </div>
    </div>
  );
}
