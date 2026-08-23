/**
 * DeleteAccountPage · public, unauthenticated. Google Play "Delete account URL".
 *
 * The explanation below stays readable for store reviewers without a session.
 * When the visitor is signed in (OTP), an in-page action calls the
 * delete-own-account Edge Function, signs out, and shows a done state.
 */

import { useState, useRef, type CSSProperties } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import { toUserMessage } from '../lib/errors';

const CONFIRM_WORD = 'ИЗБРИШИ';

const SelfDeleteSection = () => {
  const { session, signOut } = useAuth();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  // Synchronous guard against a double-click firing twice before the `busy`
  // state re-render disables the button — React state updates aren't
  // applied until the next render, so two clicks in the same tick could
  // both pass a `busy` check that reads stale state.
  const submittingRef = useRef(false);

  if (done) {
    return (
      <section style={actionBoxStyle}>
        <h2 style={{ ...h2Style, marginTop: 0 }}>Профилот е избришан</h2>
        <p>Your account and all associated data have been permanently deleted. You can close this page.</p>
        <p>Профилот и сите поврзани податоци се трајно избришани. Може да ја затвориш страницата.</p>
      </section>
    );
  }

  if (!session) {
    return (
      <section style={actionBoxStyle}>
        <h2 style={{ ...h2Style, marginTop: 0 }}>Delete it yourself · Избриши сам/а</h2>
        <p>
          Signed-in users can delete their account instantly from this page.{' '}
          <a href="/login?next=/delete-account" style={linkStyle}>Sign in with your account email</a> (a one-time code is sent
          to it) and return here.
        </p>
        <p>
          Ако си најавен/а, профилот се брише веднаш од оваа страница.{' '}
          <a href="/login?next=/delete-account" style={linkStyle}>Најави се</a> со е-поштата на профилот и врати се тука.
        </p>
      </section>
    );
  }

  const onDelete = async () => {
    if (typed.trim().toUpperCase() !== CONFIRM_WORD || submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError('');
    try {
      // supabase-js's SupabaseClient rebuilds a fresh FunctionsClient on every
      // `.functions` access using only the client's static headers (the anon
      // key) — it does NOT auto-attach the current session's access token the
      // way `.from()`/`.rpc()` do. Without this, the Edge Function always sees
      // an unauthenticated caller and 401s, no matter how fresh the session is.
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (!currentSession?.access_token) {
        setError('Сесијата истече. Најави се повторно.');
        return;
      }
      const { error: fnError } = await supabase.functions.invoke('delete-own-account', {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentSession.access_token}` },
      });
      if (fnError) {
        // supabase-js wraps a non-2xx response in FunctionsHttpError with only a
        // generic .message ("Edge Function returned a non-2xx status code") —
        // the actual { error: "..." } body we send back lives on .context, the
        // raw Response, and has to be parsed out explicitly.
        let detail: unknown = fnError;
        const context = (fnError as { context?: Response }).context;
        if (context && typeof context.json === 'function') {
          try {
            const body = await context.json();
            detail = { message: typeof body?.error === 'string' ? body.error : fnError.message, status: context.status };
          } catch {
            detail = { message: fnError.message, status: context.status };
          }
        }
        if (import.meta.env.DEV) console.error('delete-own-account:', detail);
        setError(toUserMessage(detail, 'Бришењето не успеа. Обиди се повторно или прати email.'));
        return;
      }
      await signOut();
      setDone(true);
    } catch (err) {
      if (import.meta.env.DEV) console.error('delete-own-account: unexpected', err);
      setError(toUserMessage(err, 'Бришењето не успеа. Обиди се повторно или прати email.'));
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <section style={actionBoxStyle}>
      <h2 style={{ ...h2Style, marginTop: 0 }}>Избриши го мојот профил</h2>
      <p style={{ color: '#9aa3af' }}>
        Најавен/а си како <strong style={{ color: '#e7eaee' }}>{session.user.email}</strong>. Бришењето е
        трајно и не може да се врати. За потврда, напиши <strong>{CONFIRM_WORD}</strong>.
      </p>
      <input
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        placeholder={CONFIRM_WORD}
        autoComplete="off"
        spellCheck={false}
        disabled={busy}
        aria-label="Потврда за бришење"
        style={inputStyle}
      />
      {error ? <p style={{ color: '#f87171', marginTop: 8 }}>{error}</p> : null}
      <button
        type="button"
        onClick={() => void onDelete()}
        disabled={busy || typed.trim().toUpperCase() !== CONFIRM_WORD}
        style={{
          ...deleteButtonStyle,
          opacity: busy || typed.trim().toUpperCase() !== CONFIRM_WORD ? 0.5 : 1,
        }}
      >
        {busy ? 'Се брише…' : 'Избриши го профилот трајно'}
      </button>
    </section>
  );
};

export default function DeleteAccountPage() {
  return (
    <div style={pageStyle}>
      <div style={cardStyle}>
        <h1 style={{ fontSize: 28, marginBottom: 4 }}>Delete your account · Dragon</h1>
        <p style={{ color: '#9aa3af', marginBottom: 28 }}>
          App: Dragon - Health & Fitness · Developer: Dragan Jovanov
        </p>

        <SelfDeleteSection />

        <h2 style={h2Style}>How to request deletion by email</h2>
        <p>
          Send an email to{' '}
          <a href="mailto:support@draganjovanov.com" style={linkStyle}>support@draganjovanov.com</a>{' '}
          from the address registered on your account, with the subject line{' '}
          <strong>"Delete my account"</strong>. Include your account email if it's different from the
          sending address. We will confirm your request and complete the deletion within 30 days.
        </p>

        <h2 style={h2Style}>What gets deleted</h2>
        <ul style={ulStyle}>
          <li>Your profile (name, email, username, avatar)</li>
          <li>Workout logs, weight and body measurement history</li>
          <li>Nutrition diary entries and meal plan assignments</li>
          <li>Progress photos</li>
          <li>Messages, chat media, and community posts/comments you authored</li>
          <li>Push notification tokens and app preferences</li>
        </ul>

        <h2 style={h2Style}>What may be retained, and for how long</h2>
        <p>
          Once a deletion request is confirmed, all of the data above is permanently removed within
          30 days. We don't keep backups beyond that window. Messages you sent to another user may
          remain visible to that user until their own copy is deleted, since a conversation is shared
          between two accounts. We don't retain any data for legal, financial, or security purposes
          beyond this period · the app has no payments or billing records to retain.
        </p>

        <h2 style={h2Style}>Contact</h2>
        <p>
          Questions about this process: {' '}
          <a href="mailto:support@draganjovanov.com" style={linkStyle}>support@draganjovanov.com</a>
          {' '}· see also our{' '}
          <a href="/privacy" style={linkStyle}>Privacy Policy</a>.
        </p>

        <hr style={{ border: 'none', borderTop: '1px solid #232833', margin: '32px 0' }} />

        <h1 style={{ fontSize: 22, marginBottom: 4 }}>Бришење на профил · Dragon</h1>
        <p style={{ color: '#9aa3af', marginBottom: 20 }}>Апликација: Dragon · Тренер: Драган Јованов</p>
        <p>
          Прати email на{' '}
          <a href="mailto:support@draganjovanov.com" style={linkStyle}>support@draganjovanov.com</a>{' '}
          со наслов <strong>"Бришење на профил"</strong>. Профилот и сите поврзани податоци (тренинзи,
          исхрана, фотографии, пораки, објави) се бришат трајно во рок од 30 дена.
        </p>
      </div>
    </div>
  );
}

const pageStyle: CSSProperties = {
  minHeight: '100vh',
  background: '#0b0d10',
  color: '#e7eaee',
  display: 'flex',
  justifyContent: 'center',
  padding: '48px 20px',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
};

const cardStyle: CSSProperties = {
  maxWidth: 640,
  width: '100%',
  lineHeight: 1.6,
};

const h2Style: CSSProperties = {
  fontSize: 18,
  marginTop: 28,
  marginBottom: 10,
};

const ulStyle: CSSProperties = {
  paddingLeft: 20,
  marginBottom: 12,
};

const linkStyle: CSSProperties = {
  color: '#38bdf8',
};

const actionBoxStyle: CSSProperties = {
  border: '1px solid #232833',
  borderRadius: 12,
  padding: '20px 22px',
  marginBottom: 8,
  background: '#12151b',
};

const inputStyle: CSSProperties = {
  width: '100%',
  maxWidth: 260,
  display: 'block',
  padding: '10px 12px',
  borderRadius: 8,
  border: '1px solid #2c3340',
  background: '#0b0d10',
  color: '#e7eaee',
  fontSize: 15,
  letterSpacing: 1,
  marginTop: 6,
};

const deleteButtonStyle: CSSProperties = {
  marginTop: 14,
  padding: '10px 16px',
  borderRadius: 8,
  border: 'none',
  background: '#dc2626',
  color: '#fff',
  fontWeight: 600,
  fontSize: 14,
  cursor: 'pointer',
};
