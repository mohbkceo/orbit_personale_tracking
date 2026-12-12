import { useTranslation } from 'react-i18next';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenText, CalendarCheck2, ContactRound, FolderKanban, Goal, HandCoins, ArrowLeftRight, RefreshCw, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { Modal, SearchField } from './ui.jsx';
import { cn, displayValue } from '../utils/format.js';
import { visibleGroups } from './navigation.js';

// Open the record when the page supports it, otherwise the page filtered to it.
const destinations = {
  task: ['/panel/tasks', CalendarCheck2, (item) => `?q=${encodeURIComponent(item.label)}`],
  transaction: ['/panel/money/transactions', ArrowLeftRight, (item) => `?q=${encodeURIComponent(item.label)}`],
  goal: ['/panel/planning/goals', Goal, (item) => `?goal=${item._id}`],
  debt: ['/panel/money/debts', HandCoins],
  contact: ['/panel/personal/contacts', ContactRound],
  note: ['/panel/personal/notes', BookOpenText],
  project: ['/panel/personal/projects', FolderKanban],
  subscription: ['/panel/planning/subscriptions', RefreshCw],
};

export function SearchPalette({ open, onClose }) {
  const { t } = useTranslation();
  return <Modal open={open} onClose={onClose} title={t('navigation:ui.searchOrbit')}>{open && <Palette onClose={onClose} />}</Modal>;
}

function Palette({ onClose }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { decision } = useCapabilities();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState({ query: '', items: [] });
  const [active, setActive] = useState(0);
  const list = useRef(null);
  const term = useDebounced(query.trim(), 250);
  useEffect(() => {
    if (term.length < 2) return undefined;
    let current = true;
    api.get('/search', { params: { q: term } }).then((response) => { if (current) setFound({ query: term, items: response.data }); }).catch(() => { if (current) setFound({ query: term, items: [] }); });
    return () => { current = false; };
  }, [term]);
  const pages = useMemo(() => [...visibleGroups(decision).flatMap((group) => group.links).filter((link) => !link.locked).map((link) => ({ id: link.key, label: t(`navigation:${link.key}`), icon: link.icon, to: link.path })), { id: 'settings', label: t('settings'), icon: Settings, to: '/panel/settings' }], [decision, t]);
  const searching = query.trim().length >= 2;
  const matches = pages.filter((page) => !query.trim() || page.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const records = searching && found.query === term ? found.items.map((item) => {
    const [path, icon, params] = destinations[item.resultType] || ['/panel', CalendarCheck2];
    return { id: `${item.resultType}-${item._id}`, label: item.label, hint: displayValue(item.resultType), icon, to: `${path}${params?.(item) || ''}` };
  }) : [];
  const options = [...records, ...matches];
  const index = Math.min(active, Math.max(0, options.length - 1));
  const go = (option) => { if (!option) return; navigate(option.to); onClose(); };
  const onKey = (event) => {
    if (event.key === 'Enter') { event.preventDefault(); go(options[index]); return; }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key) || !options.length) return;
    event.preventDefault();
    const next = (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    setActive(next);
    list.current?.children[next]?.scrollIntoView({ block: 'nearest' });
  };
  return <div onKeyDown={onKey}>
    <SearchField autoFocus value={query} onChange={(value) => { setQuery(value); setActive(0); }} label={t('common:panel.searchHint')} />
    <ul ref={list} className="-mx-2 mt-3 max-h-80 overflow-y-auto">
      {options.map((option, position) => <li key={option.id}><button type="button" tabIndex={-1} onMouseMove={() => setActive(position)} onClick={() => go(option)} className={cn('flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 text-start text-sm', position === index && 'bg-hover')}>
        <option.icon size={16} className="shrink-0 text-muted" /><span className="min-w-0 flex-1 truncate font-medium">{option.label}</span>{option.hint && <span className="shrink-0 text-xs text-muted">{option.hint}</span>}
      </button></li>)}
    </ul>
    {searching && found.query === term && !options.length && <p role="status" className="py-8 text-center text-sm text-muted">{t('navigation:ui.noMatchingRecords')}</p>}
  </div>;
}
