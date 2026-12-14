/**
 * SupportPage · public, unauthenticated. App Store / Play Store "Support URL".
 */

import type { CSSProperties } from 'react';

export default function SupportPage() {
  return (
    <div style={pageStyle}>
      <div style={cardStyle}>
        <h1 style={{ fontSize: 28, marginBottom: 8 }}>Поддршка · Dragon</h1>
        <p style={{ color: 'var(--color-text-secondary, #9aa3af)', marginBottom: 24 }}>
          Апликација на персоналниот тренер Драган Јованов.
        </p>

        <h2 style={h2Style}>Имаш прашање или проблем?</h2>
        <p>
          Пишете ни на{' '}
          <a href="mailto:support@draganjovanov.com" style={linkStyle}>
            support@draganjovanov.com
          </a>{' '}
          и ќе одговориме што побрзо.
        </p>

        <h2 style={h2Style}>Најчесто прашувано</h2>
        <p><strong>Како се најавувам?</strong><br />
          Со твојот email · апликацијата испраќа 6-цифрен код за најава, без лозинка.
        </p>
        <p><strong>Не добив код за најава.</strong><br />
          Провери го спам фолдерот. Ако сепак не пристигне, пишете ни на поддршка со email адресата
          што ја користиш во апликацијата.
        </p>
        <p><strong>Како добивам план за тренинг или исхрана?</strong><br />
          Плановите ги доделува твојот тренер директно во апликацијата · нема самостојна набавка
          или плаќање во апликацијата.
        </p>
        <p><strong>Како да го избришам мојот профил?</strong><br />
          Прати барање на support@draganjovanov.com · профилот и сите поврзани податоци се бришат
          трајно во рок од 30 дена.
        </p>

        <h2 style={h2Style}>Правни</h2>
        <p>
          <a href="/privacy" style={linkStyle}>Политика за приватност</a>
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

const linkStyle: CSSProperties = {
  color: '#5aa242',
};
