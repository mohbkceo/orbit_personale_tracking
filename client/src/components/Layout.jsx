import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarCheck2, CircleHelp, Command, House, LockKeyhole, LogOut, Menu as MenuIcon, Moon, Plus, Search, Settings, Sparkles, Sun, WalletCards, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/useApp.js';
import { useAuth } from '../context/useAuth.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { useDialog } from '../hooks/useDialog.js';
import { cn } from '../utils/format.js';
import { api } from '../api/client.js';
import { LanguageSelector } from '../i18n/LanguageSelector.jsx';
import logo from '../marketing/assets/orbit-mark.webp';
import { Menu } from './Menu.jsx';
import { QuickAdd } from './QuickAdd.jsx';
import { SearchPalette } from './SearchPalette.jsx';
import { SkeletonPage } from './ui.jsx';
import { TelegramControl, TelegramConnectionDialog } from './TelegramConnection.jsx';
import { resolveLink, navigationGroups, visibleGroups } from './navigation.js';

// Transactions, Expenses and Income are tabs of one page: no page transition between them.
const moneyTabs = /^\/panel\/money\/(transactions|expenses|income)$/;
const pageKey = (path) => moneyTabs.test(path) ? 'money' : path;

function Brand() {
  const { t } = useTranslation();
  return <Link to="/panel" className="flex items-center gap-2 text-sidebar-text" aria-label={t('navigation:ui.orbitDashboard')}>
    <img src={logo} alt="" width="26" height="26" className="h-[26px] w-[26px] object-contain" draggable={false} />
    <span className="font-display text-lg font-bold tracking-tight">Orbit</span>
  </Link>;
}

function SidebarLink({ link, close }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const active = link.paths.includes(pathname);
  const Icon = link.icon;
  return <Link to={link.path} onClick={close} aria-current={active ? 'page' : undefined} className={cn(
    'flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors lg:min-h-8',
    active ? 'bg-sidebar-selected font-semibold text-sidebar-text shadow-[0_1px_2px_rgb(16_20_26/.06)]' : 'text-sidebar-text hover:bg-sidebar-hover',
  )}>
    <Icon size={17} strokeWidth={active ? 2.1 : 1.8} className={active ? 'text-primary' : 'text-sidebar-muted'} />
    <span className="flex-1 truncate">{t(link.key === 'settings' ? 'settings' : `navigation:${link.key}`)}</span>
    {link.locked && <LockKeyhole size={13} className="text-sidebar-muted" aria-label={t('locked')} />}
  </Link>;
}

const settingsLink = { key: 'settings', path: '/panel/settings', paths: ['/panel/settings'], icon: Settings };

function Sidebar({ open, close }) {
  const { t } = useTranslation();
  const { decision } = useCapabilities();
  // As a mobile drawer this behaves like a dialog; on desktop it is never "open".
  const ref = useDialog(open, close);
  return <aside ref={ref} tabIndex={-1} data-open={open} className="orbit-sidebar fixed inset-y-0 start-0 z-50 flex w-[272px] flex-col border-e border-border bg-sidebar text-sidebar-text outline-none transition-transform duration-200 max-lg:shadow-lift max-lg:data-[open=false]:invisible lg:w-[224px]">
    <div className="flex h-14 shrink-0 items-center justify-between px-4">
      <Brand />
      <button type="button" className="icon-btn lg:hidden" aria-label={t('closeMenu')} onClick={close}><X size={19} /></button>
    </div>
    <nav aria-label={t('navigation:main')} className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
      {visibleGroups(decision).map((group) => <div key={group.key} className="mt-4 first:mt-1">
        {group.key !== 'home' && <p className="px-2.5 pb-1 text-xs font-medium text-sidebar-muted">{t(`navigation:groups.${group.key}`)}</p>}
        <div className="space-y-0.5">{group.links.map((link) => <SidebarLink key={link.key} link={link} close={close} />)}</div>
      </div>)}
    </nav>
    <div className="shrink-0 border-t border-border p-2"><SidebarLink link={settingsLink} close={close} /></div>
  </aside>;
}

function AccountMenu({ toggleTheme, darkMode }) {
  const { t } = useTranslation();
  const { user, access, logout } = useAuth();
  const navigate = useNavigate();
  const initials = user?.fullName?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'ME';
  return <Menu
    label={t('navigation:ui.openAccountMenu')}
    className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-text max-sm:h-9 max-sm:w-9"
    trigger={initials}
    items={[
      { label: t('settings'), icon: Settings, onSelect: () => navigate('/panel/settings') },
      access?.planType === 'FREE' && { label: t('subscribe:explorePlans'), icon: Sparkles, onSelect: () => navigate('/subscribe') },
      { label: t('gettingStarted'), icon: CircleHelp, onSelect: () => navigate('/onboarding') },
      { label: t(darkMode ? 'navigation:ui.lightMode' : 'navigation:ui.darkMode'), icon: darkMode ? Sun : Moon, onSelect: toggleTheme },
      { separator: 'session' },
      { label: t('logout'), icon: LogOut, onSelect: logout },
    ]}
  >{() => <div className="mb-1 space-y-2.5 border-b border-border px-2.5 pb-3 pt-2">
    <div><p className="truncate text-[13px] font-semibold">{user?.fullName || t('navigation:ui.orbitUser')}</p><p className="truncate text-xs text-muted"><bdi dir="ltr">{user?.phone || user?.email}</bdi></p></div>
    <LanguageSelector />
  </div>}</Menu>;
}

function Header({ openSearch, openQuickAdd, toggleTheme, darkMode, quickAccess }) {
  const { t } = useTranslation();
  return <header className="sticky top-0 z-30 border-b border-border bg-surface">
    <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-2 px-4 sm:px-6">
      <div className="lg:hidden"><Brand /></div>
      {quickAccess && <button type="button" onClick={openSearch} aria-label={t('search')} className="flex h-9 items-center gap-2.5 rounded-lg text-sm text-muted hover:bg-hover max-lg:ms-auto max-lg:w-10 max-lg:justify-center lg:w-full lg:max-w-md lg:border lg:border-border lg:bg-surface-alt lg:px-3">
        <Search size={17} className="shrink-0" /><span className="truncate max-lg:hidden">{t('search')}</span>
        <kbd className="ms-auto flex items-center gap-0.5 font-sans text-xs text-muted max-lg:hidden" dir="ltr"><Command size={11} />K</kbd>
      </button>}
      <div className={cn('flex shrink-0 items-center gap-2', quickAccess ? 'lg:ms-auto' : 'ms-auto')}>
        <TelegramControl />
        {quickAccess && <button type="button" className="btn-secondary max-sm:hidden" onClick={openQuickAdd}><Plus size={16} />{t('quickAdd')}</button>}
        <AccountMenu toggleTheme={toggleTheme} darkMode={darkMode} />
      </div>
    </div>
  </header>;
}

function MobileNav({ openMenu, openQuickAdd, quickAccess }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { decision } = useCapabilities();
  const transactions = resolveLink(navigationGroups.find((group) => group.key === 'finances').links[0], decision);
  const item = 'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium';
  const state = (active) => cn(item, active ? 'text-primary' : 'text-muted');
  const money = transactions.paths.includes(pathname);
  return <nav aria-label={t('navigation:mobile')} className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
    <div className="flex h-16 items-stretch">
      <NavLink to="/panel" end className={({ isActive }) => state(isActive)}><House size={20} />{t('navigation:home')}</NavLink>
      <NavLink to="/panel/tasks" className={({ isActive }) => state(isActive)}><CalendarCheck2 size={20} />{t('navigation:tasks')}</NavLink>
      {quickAccess && <button type="button" className={item} onClick={openQuickAdd} aria-label={t('quickAdd')}><span className="grid h-11 w-11 place-items-center rounded-full bg-primary text-primary-text"><Plus size={22} /></span></button>}
      <Link to={transactions.path} aria-current={money ? 'page' : undefined} className={state(money)}><WalletCards size={20} />{t('navigation:money')}</Link>
      <button type="button" className={state(!money && !['/panel', '/panel/tasks'].includes(pathname))} onClick={openMenu}><MenuIcon size={20} />{t('more')}</button>
    </div>
  </nav>;
}

export function Layout() {
  const { t } = useTranslation();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const { setQuickAddOpen, darkMode, setSettings, toast } = useApp();
  const { allowed } = useCapabilities();
  const { pathname } = useLocation();
  const quickAccess = allowed('quick-access');
  const key = pageKey(pathname);

  useEffect(() => { setMenu(false); }, [pathname]);
  useEffect(() => { window.scrollTo(0, 0); }, [key]);
  useEffect(() => {
    const handler = (event) => {
      if (!quickAccess || event.defaultPrevented || event.altKey) return;
      const key = event.key?.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === 'k') { event.preventDefault(); setSearch(true); return; }
      if (event.ctrlKey || event.metaKey || key !== 'n') return;
      const target = document.activeElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName) || target?.isContentEditable || document.querySelector('[role="dialog"],[role="menu"]')) return;
      event.preventDefault(); setQuickAddOpen(true);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setQuickAddOpen, quickAccess]);

  const toggleTheme = async () => {
    const mode = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
    try { const response = await api.patch('/settings', { appearance: { mode } }); setSettings(response.data); }
    catch (error) { toast(error.message, 'error'); }
  };

  return <div data-orbit-panel-root className="min-h-screen bg-canvas">
    <a href="#panel-content" className="btn-primary fixed start-4 top-2 z-[95] -translate-y-20 focus:translate-y-0">{t('common:panel.skipToContent')}</a>
    <Sidebar open={menu} close={() => setMenu(false)} />
    {menu && <div aria-hidden="true" className="fixed inset-0 z-[45] bg-black/45 lg:hidden" onClick={() => setMenu(false)} />}
    <div className="min-w-0 lg:ps-[224px]">
      <Header quickAccess={quickAccess} openSearch={() => setSearch(true)} openQuickAdd={() => setQuickAddOpen(true)} toggleTheme={toggleTheme} darkMode={darkMode} />
      <main id="panel-content" className="mx-auto max-w-[1200px] px-4 pb-28 pt-5 sm:px-6 lg:pb-12 lg:pt-6">
        <div key={key} className="page-enter"><Suspense fallback={<SkeletonPage />}><Outlet /></Suspense></div>
      </main>
    </div>
    <MobileNav quickAccess={quickAccess} openMenu={() => setMenu(true)} openQuickAdd={() => setQuickAddOpen(true)} />
    <QuickAdd />
    <SearchPalette open={search} onClose={() => setSearch(false)} />
    <TelegramConnectionDialog />
  </div>;
}
