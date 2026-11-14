import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LanguageSelector } from '../i18n/LanguageSelector.jsx';
import { analytics } from '../analytics/client.js';
import { EVENTS } from '../analytics/events.js';
import orbitMark from './assets/orbit-mark.webp';

const links = [
  ['Features', '/features'],
  ['Pricing', '/pricing'],
  ['About', '/about'],
];

export function MarketingHeader({ isHome }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const menuToggle = useRef(null);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        menuToggle.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <header className={isHome ? 'marketing-header orbit-home-header' : 'marketing-header mt-8'}>
      <div className="marketing-header-inner">
        <Link to="/" className="marketing-brand" aria-label={t('marketing:home')}>
          <img src={orbitMark} width="40" height="40" alt="" />
          <span>Orbit</span>
        </Link>
        {!isHome && (
          <nav aria-label={t('marketing:publicNavigation')} className="marketing-desktop-nav">
            {links.map(([label, to]) => (
              <NavLink key={to} to={to}>
                {t(`marketing:${label.toLowerCase()}`)}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="marketing-header-actions">
          <LanguageSelector className="marketing-language-selector" />
          <Link to="/login" className="marketing-sign-in">
            {t('auth:signIn')}
          </Link>
          {!isHome && (
            <Link to="/register" className="marketing-button marketing-button-primary">
              {t('marketing:getStarted')}
            </Link>
          )}
        </div>
        <LanguageSelector className="marketing-mobile-language" />
        <button
          type="button"
          ref={menuToggle}
          className="marketing-menu-toggle"
          aria-label={t(open ? 'marketing:closeMenu' : 'marketing:openMenu')}
          aria-expanded={open}
          aria-controls="marketing-mobile-menu"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={23} aria-hidden="true" /> : <Menu size={23} aria-hidden="true" />}
        </button>
      </div>
      <nav
        id="marketing-mobile-menu"
        aria-label={t(isHome ? 'marketing:publicNavigation' : 'marketing:mobileNavigation')}
        className="marketing-mobile-nav"
        hidden={!open}
      >
        {links.map(([label, to]) => (
          <NavLink key={to} to={to} onClick={() => setOpen(false)}>
            {t(`marketing:${label.toLowerCase()}`)}
          </NavLink>
        ))}
        <Link to="/login" onClick={() => setOpen(false)}>
          {t('auth:signIn')}
        </Link>
        <Link
          to="/register"
          className={isHome ? 'orbit-button' : 'marketing-button marketing-button-primary'}
          onClick={() => {
            if (isHome) analytics.track(EVENTS.HOMEPAGE_CTA_CLICKED, { placement: 'header' });
            setOpen(false);
          }}
        >
          {t('marketing:getStarted')}
        </Link>
        {!isHome && <LanguageSelector />}
      </nav>
    </header>
  );
}
