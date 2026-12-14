/**
 * PrivacyPage · public, unauthenticated. App Store / Play Store "Privacy Policy URL".
 */

import type { CSSProperties } from 'react';

export default function PrivacyPage() {
  return (
    <div style={pageStyle}>
      <div style={cardStyle}>
        <h1 style={{ fontSize: 28, marginBottom: 4 }}>Политика за приватност</h1>
        <p style={{ color: '#9aa3af', marginBottom: 24 }}>Апликација Dragon · последно ажурирано август 2026.</p>

        <p>
          Оваа политика објаснува кои податоци ги собира апликацијата Dragon и веб-панелот за тренери,
          и како се користат. Апликацијата е наменета за клиентите и тренерите на Драган Јованов.
        </p>

        <h2 style={h2Style}>Кои податоци ги собираме</h2>
        <ul style={ulStyle}>
          <li><strong>Профил:</strong> email адреса, корисничко име, име (по избор), профилна слика.</li>
          <li><strong>Здравје и фитнес:</strong> тренинзи и серии, телесна тежина, мерки, дневник за исхрана,
            прогрес фотографии кои самите ги прикачувате.</li>
          <li><strong>Комуникација:</strong> пораки со тренерот и со други корисници, објави и коментари
            во заедницата, гласовни/фото/видео прилози во разговор.</li>
          <li><strong>Уред:</strong> push-нотификациски токен, за да ви праќаме известувања.</li>
        </ul>
        <p>Не собираме локација, контакти, ниту податоци за плаќање · апликацијата нема вградени купувања.</p>

        <h2 style={h2Style}>Како ги користиме податоците</h2>
        <ul style={ulStyle}>
          <li>За да функционира апликацијата: чување на твоите тренинзи, план за исхрана и напредок.</li>
          <li>За да те поврземе со твојот тренер преку пораки и известувања.</li>
          <li>Прогрес фотографиите и мерките се видливи само за тебе и твојот тренер.</li>
        </ul>
        <p>Не продаваме и не споделуваме податоци со трети страни за реклами. Немаме аналитика или
          следење на однесувањето за маркетинг цели.</p>

        <h2 style={h2Style}>Обработувачи што ги користиме</h2>
        <ul style={ulStyle}>
          <li><strong>Supabase</strong> · база на податоци, најава и складирање датотеки.</li>
          <li><strong>Cloudflare R2</strong> · складирање видеа и слики за вежбите.</li>
          <li><strong>Resend</strong> · испраќање на email код за најава.</li>
          <li><strong>Expo / Apple / Google</strong> · испраќање push известувања.</li>
        </ul>

        <h2 style={h2Style}>Твои права</h2>
        <p>
          Можеш во секое време да побараш увид, измена или бришење на твоите податоци, преку email на{' '}
          <a href="mailto:support@draganjovanov.com" style={linkStyle}>support@draganjovanov.com</a>.
          Профилот и сите поврзани податоци се бришат трајно во рок од 30 дена од барањето.
        </p>

        <h2 style={h2Style}>Деца</h2>
        <p>Апликацијата не е наменета за лица под 16 години.</p>

        <h2 style={h2Style}>Контакт</h2>
        <p>
          Прашања за оваа политика: {' '}
          <a href="mailto:support@draganjovanov.com" style={linkStyle}>support@draganjovanov.com</a>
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
  color: '#5aa242',
};
