import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { CheckCircle2, X, XCircle } from 'lucide-react';
import { api } from '../api/client.js';
import { AppContext } from './AppContextBase.js';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { RewardOverlay } from '../animations/RewardOverlay.jsx';
import { rewardConfig } from '../animations/rewardConfig.js';
import { toastMotion, reduced, rewardHold } from '../animations/motionPresets.js';
import { useAuth } from './useAuth.js';
import { applyAppearance, clearAppearance, defaults, normalizeAppearance } from '../appearance/themes.js';
import { useTranslation } from 'react-i18next';
import { setFormatPreferences } from '../utils/format.js';

export function AppProvider({ children }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [settings, setSettings] = useState(() => {
    try { return { name: 'My workspace', defaultCurrency: 'DZD', appearance: normalizeAppearance(JSON.parse(localStorage.getItem(`orbit-appearance:${user.id}`))) }; }
    catch { return { name: 'My workspace', defaultCurrency: 'DZD', appearance: defaults }; }
  });
  const [toasts, setToasts] = useState([]);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [activeReward, setActiveReward] = useState(null);
  const [darkMode, setDarkMode] = useState(false);
  const reduce = useReducedMotion() || settings.appearance?.motion === 'reduced';
  setFormatPreferences(settings);

  // `action` is an optional { label, onSelect }, e.g. Undo. Those stay up longer.
  const toast = useCallback((message, type = 'success', action = null) => {
    const id = crypto.randomUUID(); setToasts((items) => [...items, { id, message, type, action }].slice(-3));
    window.setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), action ? 7000 : type === 'error' ? 6000 : 3500);
  }, []);
  // Returns whether the celebration was shown, so callers can fall back to a toast.
  const reward = useCallback((event, detail) => {
    const config = rewardConfig[event];
    if (!config || reduce) return false;
    const id = crypto.randomUUID();
    setActiveReward({ ...config, effect: settings.appearance?.personality === 'focus' ? 'none' : settings.appearance?.personality === 'expressive' && config.level === 'major' ? 'celebration' : config.effect, id, detail });
    window.setTimeout(() => setActiveReward((current) => current?.id === id ? null : current), rewardHold[config.level]);
    return true;
  }, [reduce, settings.appearance?.personality]);

  useEffect(() => { api.get('/settings').then((response) => setSettings(response.data)).catch(() => {}); }, [user.id]);
  useEffect(() => { const sync = (event) => setSettings(event.detail); window.addEventListener('orbit:settings-synced', sync); return () => window.removeEventListener('orbit:settings-synced', sync); }, []);
  useLayoutEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const appearance = normalizeAppearance(settings.appearance, settings.theme);
    const sync = () => { applyAppearance(appearance, media); setDarkMode(document.documentElement.classList.contains('dark')); };
    sync();
    media.addEventListener('change', sync);
    localStorage.setItem(`orbit-appearance:${user.id}`, JSON.stringify(appearance));
    return () => media.removeEventListener('change', sync);
  }, [settings.appearance, settings.theme, user.id]);
  useEffect(() => clearAppearance, []);

  const value = useMemo(() => ({ settings, setSettings, darkMode, toast, reward, quickAddOpen, setQuickAddOpen }), [settings, darkMode, toast, reward, quickAddOpen]);
  return <AppContext.Provider value={value}>{children}<div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-[95] flex flex-col items-center gap-2 lg:bottom-6"><AnimatePresence initial={false}>{toasts.map((item) => <motion.div key={item.id} layout={!reduce} {...(reduce ? reduced(toastMotion) : toastMotion)} className="pointer-events-auto flex max-w-full items-center gap-2.5 rounded-lg bg-[#1d2126] px-3.5 py-2.5 text-[13px] font-medium text-white shadow-lift">{item.type === 'error' ? <XCircle size={17} className="shrink-0 text-[#ec8994]" /> : <CheckCircle2 size={17} className="shrink-0 text-[#6fc49a]" />}<span className="min-w-0 flex-1 break-words">{item.message}</span>{item.action && <button type="button" className="shrink-0 rounded px-1 font-semibold underline underline-offset-2" onClick={() => { setToasts((items) => items.filter((v) => v.id !== item.id)); item.action.onSelect(); }}>{item.action.label}</button>}<button type="button" className="-me-1 shrink-0 rounded p-1 text-white/70 hover:text-white" onClick={() => setToasts((items) => items.filter((v) => v.id !== item.id))} aria-label={t('notifications:dismiss')}><X size={16} /></button></motion.div>)}</AnimatePresence></div><RewardOverlay reward={activeReward}/></AppContext.Provider>;
}
