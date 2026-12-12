import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { BookOpenText, Check, ContactRound, FolderKanban, HeartPulse, Plus, Trash2 } from 'lucide-react';
import { endpoints } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { useConfirm } from '../context/ConfirmContext.js';
import { useData } from '../hooks/useData.js';
import { cn, dayKey, displayValue, formatDate, formatNumber } from '../utils/format.js';
import { Menu } from '../components/Menu.jsx';
import { EmptyState, ErrorState, Modal, ModalActions, PageHeader, SkeletonRows, StatusBadge } from '../components/ui.jsx';

const configs = {
  contacts: { icon: ContactRound, fields: [['name', 'text'], ['phone', 'tel'], ['email', 'email'], ['telegram', 'text'], ['notes', 'textarea']] },
  projects: { icon: FolderKanban, fields: [['name', 'text'], ['description', 'textarea'], ['status', ['active', 'planned', 'on_hold', 'completed', 'cancelled']], ['targetDate', 'date']] },
  notes: { icon: BookOpenText, fields: [['title', 'text'], ['content', 'textarea']] },
  habits: { icon: HeartPulse, fields: [['name', 'text'], ['frequency', ['daily', 'weekdays', 'weekly']], ['target', 'number']] },
};
const projectStatuses = configs.projects.fields[2][1];
const fieldLabel = (kind, key) => kind === 'projects' && key === 'name' ? 'projectName' : kind === 'habits' && key === 'name' ? 'habitName' : key;

function ResourceForm({ kind, onClose, onSaved }) {
  const { t } = useTranslation();
  const { toast } = useApp();
  const { fields } = configs[kind];
  const [form, setForm] = useState(() => Object.fromEntries(fields.map(([key, type]) => [key, Array.isArray(type) ? type[0] : type === 'number' ? 1 : ''])));
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await endpoints.create(kind, form);
      toast(t('common:dynamic.itemAdded', { item: t(`common:resources.${kind}.singular`) }));
      onSaved();
      onClose();
    } catch (error) {
      toast(error.message, 'error');
      setBusy(false);
    }
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      {fields.map(([key, type], index) => {
        const shared = { className: 'field', value: form[key], onChange: set(key), autoFocus: index === 0, required: index === 0 };
        return (
          <label key={key} className="block">
            <span className="label">{t(`common:fields.${fieldLabel(kind, key)}`)}</span>
            {type === 'textarea' ? <textarea rows="4" {...shared} /> : Array.isArray(type) ? <select {...shared}>{type.map((value) => <option key={value} value={value}>{displayValue(value)}</option>)}</select> : <input type={type} min={type === 'number' ? 0 : undefined} {...shared} />}
          </label>
        );
      })}
      <ModalActions>
        <button type="button" className="btn-secondary" onClick={onClose}>{t('cancel')}</button>
        <button disabled={busy} className="btn-primary">{t(busy ? 'common:saving' : 'common:ui.save')}</button>
      </ModalActions>
    </form>
  );
}

const details = {
  contacts: (item, t) => item.phone || item.email || item.telegram || t('common:ui.noContactDetails'),
  projects: (item, t) => [item.targetDate && t('common:dynamic.targetDate', { date: formatDate(item.targetDate) }), item.description].filter(Boolean).join(' · '),
  habits: (item, t) => `${displayValue(item.frequency)} · ${formatNumber(item.logs?.length || 0)} ${t('common:ui.totalCheckInsTarget')} ${formatNumber(item.target)}`,
};

export default function Personal({ kind }) {
  const { t } = useTranslation();
  const { toast } = useApp();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const { icon: Icon } = configs[kind];
  const { data, loading, error, reload } = useData(() => endpoints.list(kind), kind);
  const items = data?.data || [];
  const title = t(`common:resources.${kind}.title`);
  async function run(request, message) {
    try {
      await request();
      if (message) toast(t(message));
      reload();
    } catch (failure) {
      toast(failure.message, 'error');
    }
  }
  async function remove(item) {
    if (await confirm({ title: t('common:ui.deleteThisRecord'), message: `${item.name || item.title}. ${t('common:panel.cannotUndo')}` })) run(() => endpoints.remove(kind, item._id), 'common:ui.recordDeleted');
  }
  const menu = (item) => <Menu label={t('common:panel.actionsFor', { name: item.name || item.title })} items={[
    ...(kind === 'projects' ? projectStatuses.filter((status) => status !== item.status).map((status) => ({ label: displayValue(status), onSelect: () => run(() => endpoints.update(kind, item._id, { status })) })) : []),
    kind === 'projects' && { separator: 'delete' },
    { label: t('common:delete'), icon: Trash2, danger: true, onSelect: () => remove(item) },
  ]} />;
  const add = <button type="button" className="btn-primary" onClick={() => setOpen(true)}><Plus size={16} />{t('common:dynamic.addItem', { item: t(`common:resources.${kind}.singular`) })}</button>;
  const today = dayKey(new Date());
  return (
    <>
      <PageHeader title={title} actions={items.length > 0 && add} />
      {loading ? <div className="panel"><SkeletonRows rows={4} /></div> : error ? <div className="panel"><ErrorState icon={Icon} title={t('common:dynamic.itemUnavailable', { item: title })} error={error} onRetry={reload} /></div> : !items.length ? (
        <div className="panel"><EmptyState icon={Icon} title={t('common:dynamic.noItemsYet', { item: title })} description={t(`common:resources.${kind}.description`)} action={add} /></div>
      ) : kind === 'notes' ? (
        <section className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <article key={item._id} className="panel p-4">
              <div className="flex items-start justify-between gap-2"><h2 className="min-w-0 break-words text-sm font-semibold">{item.title}</h2><div className="-me-2 -mt-1.5">{menu(item)}</div></div>
              <p className="mt-1 line-clamp-[12] whitespace-pre-line break-words text-sm leading-6 text-muted">{item.content || t('common:ui.emptyNote')}</p>
              <p className="mt-3 text-xs text-muted">{t('common:ui.updated')} {formatDate(item.updatedAt)}</p>
            </article>
          ))}
        </section>
      ) : (
        <section className="panel">
          {items.map((item) => {
            const done = kind === 'habits' && item.logs?.some((log) => log.date?.slice(0, 10) === today);
            return (
              <div key={item._id} className="list-row">
                {kind === 'habits' && <button type="button" disabled={done} aria-label={`${t('common:ui.habitCheckedIn')}: ${item.name}`} onClick={() => run(() => endpoints.create(`habits/${item._id}/log`, { value: 1 }), 'common:ui.habitCheckedIn')} className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-full border', done ? 'border-success bg-success/10 text-success' : 'border-text/30 text-muted hover:border-primary hover:text-primary')}><Check size={16} /></button>}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.name}</p>
                  <p className="truncate text-xs text-muted">{details[kind](item, t)}</p>
                  {kind === 'contacts' && item.notes && <p className="truncate text-xs text-muted">{item.notes}</p>}
                </div>
                {kind === 'projects' && <StatusBadge tone={item.status === 'completed' ? 'success' : item.status === 'active' ? 'info' : 'neutral'}>{item.status}</StatusBadge>}
                {menu(item)}
              </div>
            );
          })}
        </section>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={t('common:dynamic.addItem', { item: t(`common:resources.${kind}.singular`) })}>{open && <ResourceForm key={kind} kind={kind} onClose={() => setOpen(false)} onSaved={reload} />}</Modal>
    </>
  );
}
