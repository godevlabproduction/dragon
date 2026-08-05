/**
 * DeleteAccountPage · public, unauthenticated. Google Play "Delete account URL".
 */

import type { CSSProperties } from 'react';

export default function DeleteAccountPage() {
  return (
    <div style={pageStyle}>
      <div style={cardStyle}>
        <h1 style={{ fontSize: 28, marginBottom: 4 }}>Delete your account · Dragon</h1>
        <p style={{ color: '#9aa3af', marginBottom: 28 }}>
          App: Dragon - Health & Fitness · Developer: Dragan Jovanov
        </p>

        <h2 style={h2Style}>How to request deletion</h2>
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
