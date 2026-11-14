import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Send,
  Target,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { analytics } from '../analytics/client.js';
import { EVENTS } from '../analytics/events.js';
import { marketingContent } from '../i18n/marketingContent.js';
import { ProductPreview } from './ProductPreview.jsx';
import heroArt from './assets/hero.svg';
import workspaceArt from './assets/workspace.svg';
import focusArt from './assets/focus.svg';
import goalsArt from './assets/goals.svg';
import promoArt from './assets/promo.svg';
import orbitMark from './assets/orbit-mark.webp';
import './landing.css';

const features = [
  { key: 'tasks', Icon: ListChecks, section: 'orbit-tasks' },
  { key: 'goals', Icon: Target, section: 'orbit-goals' },
  { key: 'money', Icon: Wallet, section: 'orbit-workspace' },
  { key: 'reminders', Icon: Bell, section: 'orbit-workspace' },
  { key: 'telegram', Icon: Send, section: 'orbit-demo' },
  { key: 'events', Icon: CalendarDays, section: 'orbit-workspace' },
];

function StartLink({ placement, children }) {
  return (
    <Link
      to="/register"
      className="orbit-button"
      onClick={() => analytics.track(EVENTS.HOMEPAGE_CTA_CLICKED, { placement })}
    >
      {children}
    </Link>
  );
}

function FeatureStrip({ copy, rtl }) {
  const list = useRef(null);
  const [edges, setEdges] = useState({ atStart: true, atEnd: true });

  function updateControls() {
    if (!list.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = list.current;
    const offset = Math.abs(scrollLeft);
    const atStart = offset < 2;
    const atEnd = scrollWidth - clientWidth - offset < 2;
    setEdges((current) =>
      current.atStart === atStart && current.atEnd === atEnd ? current : { atStart, atEnd },
    );
  }

  useEffect(() => {
    const observer = new ResizeObserver(updateControls);
    observer.observe(list.current);
    updateControls();
    return () => observer.disconnect();
  }, [rtl]);

  function scrollFeatures(direction) {
    const track = list.current;
    track.scrollBy({ left: direction * (rtl ? -1 : 1) * track.clientWidth * 0.8 });
  }

  return (
    <nav className="orbit-feature-strip" aria-label={copy.featureNav}>
      <div className="orbit-container orbit-feature-strip-inner">
        <button
          type="button"
          className="orbit-strip-arrow"
          aria-label={copy.previousFeatures}
          aria-controls="orbit-feature-links"
          aria-disabled={edges.atStart}
          onClick={() => {
            if (!edges.atStart) scrollFeatures(-1);
          }}
        >
          <ChevronLeft size={19} aria-hidden="true" />
        </button>
        <ul
          className="orbit-feature-links"
          id="orbit-feature-links"
          ref={list}
          onScroll={updateControls}
        >
          {features.map(({ key, Icon, section }) => (
            <li key={key}>
              <a
                href={'#' + section}
                onClick={
                  key === 'telegram'
                    ? () =>
                        analytics.track(EVENTS.HOMEPAGE_DEMO_INTERACTION, { action: 'navigate' })
                    : undefined
                }
              >
                <span className="orbit-feature-icon" data-feature={key}>
                  <Icon size={20} strokeWidth={2.4} aria-hidden="true" />
                </span>
                {copy.categories[key]}
              </a>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="orbit-strip-arrow"
          aria-label={copy.nextFeatures}
          aria-controls="orbit-feature-links"
          aria-disabled={edges.atEnd}
          onClick={() => {
            if (!edges.atEnd) scrollFeatures(1);
          }}
        >
          <ChevronRight size={19} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

function FeatureSection({ id, copy, art, artFirst = false }) {
  return (
    <section
      id={id}
      className="orbit-section orbit-feature"
      aria-labelledby={id + '-title'}
      tabIndex={-1}
    >
      <div className="orbit-container orbit-split" data-art-first={artFirst} data-reveal>
        <div className="orbit-copy">
          <h2 id={id + '-title'}>{copy.title}</h2>
          <p>{copy.body}</p>
        </div>
        <img
          className="orbit-feature-art"
          src={art}
          alt={copy.art}
          width="500"
          height="330"
          loading="lazy"
          decoding="async"
        />
      </div>
    </section>
  );
}

function TelegramSection({ copy, startLabel }) {
  const [active, setActive] = useState('expense');
  const example = copy.examples[active];

  function selectExample(id) {
    if (id === active) return;
    setActive(id);
    analytics.track(EVENTS.HOMEPAGE_DEMO_INTERACTION, { action: 'switch', example: id });
  }

  return (
    <section
      className="orbit-section orbit-telegram"
      id="orbit-demo"
      aria-labelledby="orbit-demo-title"
      tabIndex={-1}
    >
      <div className="orbit-container orbit-split" data-art-first="true" data-reveal>
        <div className="orbit-copy">
          <h2 id="orbit-demo-title">{copy.title}</h2>
          <p>{copy.body}</p>
          <div className="orbit-demo-options" role="group" aria-label={copy.selector}>
            {Object.entries(copy.examples).map(([id, { label }]) => (
              <button
                key={id}
                type="button"
                className="orbit-button orbit-button--secondary"
                aria-pressed={active === id}
                aria-controls="orbit-telegram-example"
                onClick={() => selectExample(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="orbit-demo-note">{copy.notice}</p>
          <StartLink placement="demo">{startLabel}</StartLink>
        </div>
        <figure className="orbit-telegram-figure" id="orbit-telegram-example">
          <div className="orbit-telegram-art">
            <svg
              className="orbit-telegram-decoration"
              viewBox="0 0 500 410"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M49 263C9 195 58 121 131 111c49-7 85 10 132-5 75-25 152 10 174 83 22 75-27 143-106 164-98 27-233-8-282-90Z"
                fill="#EAF7FF"
              />
              <path
                d="M93 111c-47 24-62 64-45 85 58 69 316-87 374-11 27 36-24 81-58 93"
                stroke="#94D4EF"
                strokeWidth="3"
                strokeDasharray="5 8"
                strokeLinecap="round"
              />
              <path d="m360 128 105-49-30 83-29-21-20 22 3-32-29-3Z" fill="#54B8E7" />
              <path d="m389 131 59-38-42 48-20 22Z" fill="#2787B3" />
              <path
                d="M80 269v26m-13-13h26m324 13v22m-11-11h22"
                stroke="#FF9F6C"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <circle cx="103" cy="220" r="6" fill="#74C8EA" />
              <circle cx="386" cy="234" r="5" fill="#74C8EA" />
            </svg>
            <div className="orbit-telegram-screen">
              <img
                key={active}
                src={'/images/orbit-telegram/' + active + '.webp'}
                alt={example.alt}
                width="710"
                height="1070"
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>
          <figcaption aria-live="polite" aria-atomic="true">
            {example.caption}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

export default function Landing() {
  const { t, i18n } = useTranslation();
  const rtl = i18n.resolvedLanguage === 'ar';
  const copy = marketingContent[rtl ? 'ar' : 'en'].landing;
  const startLabel = t('marketing:getStarted');
  const landing = useRef(null);

  useEffect(() => {
    const { hash } = window.location;
    if (hash.startsWith('#orbit-')) document.getElementById(hash.slice(1))?.scrollIntoView();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('orbit-entered');
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.14 },
    );
    landing.current
      .querySelectorAll('[data-reveal]')
      .forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="orbit-landing" dir={rtl ? 'rtl' : 'ltr'} ref={landing}>
      <main>
        <section className="orbit-hero" aria-labelledby="orbit-hero-title">
          <div className="orbit-container orbit-split" data-art-first="true">
            <div className="orbit-hero-copy">
              <h1 id="orbit-hero-title">
                {copy.hero[0]} <span>{copy.hero[1]}</span>
              </h1>
              <p>{copy.intro}</p>
              <div className="orbit-hero-actions">
                <StartLink placement="hero">{startLabel}</StartLink>
                <Link to="/login" className="orbit-button orbit-button--secondary">
                  {copy.signIn}
                </Link>
              </div>
            </div>
            <img
              className="orbit-hero-art"
              src={heroArt}
              alt={copy.heroArt}
              width="560"
              height="464"
              fetchPriority="high"
            />
          </div>
        </section>

        <FeatureStrip copy={copy} rtl={rtl} />
        <FeatureSection id="orbit-workspace" copy={copy.workspace} art={workspaceArt} />
        <FeatureSection id="orbit-tasks" copy={copy.focus} art={focusArt} artFirst />
        <FeatureSection id="orbit-goals" copy={copy.goals} art={goalsArt} />
        <TelegramSection copy={copy.telegram} startLabel={startLabel} />

        <section
          className="orbit-section orbit-device-section"
          aria-labelledby="orbit-devices-title"
        >
          <div className="orbit-container" data-reveal>
            <div className="orbit-copy orbit-centered">
              <h2 id="orbit-devices-title">{copy.devices.title}</h2>
              <p>{copy.devices.body}</p>
            </div>
            <ProductPreview
              copy={copy.devices}
              categories={copy.categories}
              language={rtl ? 'ar' : 'en'}
            />
          </div>
        </section>

        <section className="orbit-section orbit-promo" aria-labelledby="orbit-promo-title">
          <div className="orbit-container orbit-split" data-reveal>
            <div className="orbit-copy">
              <h2 id="orbit-promo-title">{copy.promo.title}</h2>
              <Link className="orbit-button" to="/pricing">
                {copy.promo.link}
              </Link>
            </div>
            <img
              className="orbit-feature-art"
              src={promoArt}
              width="500"
              height="330"
              alt=""
              loading="lazy"
              decoding="async"
            />
          </div>
        </section>

        <section className="orbit-section orbit-steps" aria-labelledby="orbit-steps-title">
          <div className="orbit-container" data-reveal>
            <h2 id="orbit-steps-title">{copy.stepsTitle}</h2>
            <ol className="orbit-steps-list">
              {copy.steps.map(({ title, body }, index) => (
                <li key={index}>
                  <span
                    className="orbit-step-art"
                    aria-hidden="true"
                    style={{ backgroundPosition: [0, 50, 100][index] + '% center' }}
                  />
                  <div>
                    <h3>{title}</h3>
                    <p>{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="orbit-section orbit-faq" aria-labelledby="orbit-faq-title">
          <div className="orbit-container">
            <h2 id="orbit-faq-title">{copy.faqTitle}</h2>
            <div className="orbit-faq-list">
              {copy.faqs.map(({ question, answer }, index) => (
                <details key={index}>
                  <summary
                    onClick={(event) => {
                      if (!event.currentTarget.parentElement.open) {
                        analytics.track(EVENTS.HOMEPAGE_FAQ_OPENED, { faqIndex: index });
                      }
                    }}
                  >
                    {question}
                    <ChevronDown size={20} aria-hidden="true" />
                  </summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="orbit-section orbit-final" aria-labelledby="orbit-final-title">
          <div className="orbit-container orbit-centered" data-reveal>
            <h2 id="orbit-final-title">{copy.finalTitle}</h2>
            <StartLink placement="final">{startLabel}</StartLink>
          </div>
          <svg
            className="orbit-footer-wave"
            viewBox="0 0 1440 64"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0 28c135 0 168-22 309-22s199 28 364 28S893 2 1035 2s199 27 405 27v35H0Z"
              fill="currentColor"
            />
          </svg>
        </section>
      </main>
      <footer className="orbit-footer">
        <div className="orbit-container orbit-footer-inner">
          <Link to="/" className="orbit-footer-brand" aria-label={t('marketing:home')}>
            <img src={orbitMark} width="34" height="34" loading="lazy" decoding="async" alt="" />
            <b>Orbit</b>
          </Link>
          <nav aria-label={copy.footerNav}>
            <Link to="/features">{t('marketing:features')}</Link>
            <Link to="/pricing">{t('marketing:pricing')}</Link>
            <Link to="/about">{t('marketing:about')}</Link>
            <Link to="/login">{t('auth:signIn')}</Link>
          </nav>
          <small>© {new Date().getFullYear()} Orbit</small>
        </div>
      </footer>
    </div>
  );
}
