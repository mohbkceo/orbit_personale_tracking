import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { useApp } from '../context/useApp.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { Modal, Spinner, Tabs } from './ui.jsx';

const TaskForm = lazy(() => import('./forms/TaskForm.jsx').then((module) => ({ default: module.TaskForm })));
const TransactionForm = lazy(() => import('./forms/TransactionForm.jsx').then((module) => ({ default: module.TransactionForm })));
const ReminderForm = lazy(() => import('./forms/ReminderForm.jsx').then((module) => ({ default: module.ReminderForm })));
const ResourceForm = lazy(() => import('./forms/ResourceForm.jsx').then((module) => ({ default: module.ResourceForm })));
const GoalFields = lazy(() => import('./goals/GoalForm.jsx').then((module) => ({ default: module.GoalFields })));

// Each kind needs these sections to be available.
const kinds = {
  task: ['tasks'],
  expense: ['expenses', 'accounts', 'transactions'],
  income: ['income', 'accounts', 'transactions'],
  reminder: ['reminders'],
  goal: ['goals'],
  transfer: ['accounts', 'transactions'],
  project: ['projects'],
};
// Opened from the dashboard; listed as a tab only while in use.
const occasional = ['transfer', 'project'];
/** Start on whatever the current page is about. */
const suggested = (pathname) => {
  if (pathname.endsWith('/income')) return 'income';
  if (/\/(money|planning\/(bills|subscriptions))/.test(pathname)) return 'expense';
  if (pathname.endsWith('/reminders')) return 'reminder';
  return pathname.endsWith('/goals') ? 'goal' : 'task';
};
const refresh = () => window.dispatchEvent(new Event('orbit:refresh'));

export function QuickAdd() {
  const { t } = useTranslation();
  const { quickAddOpen, setQuickAddOpen } = useApp();
  const { allowed } = useCapabilities();
  const { pathname } = useLocation();
  const [kind, setKind] = useState('task');
  useEffect(() => { if (quickAddOpen) setKind(typeof quickAddOpen === 'string' ? quickAddOpen : suggested(pathname)); }, [quickAddOpen, pathname]);
  const available = Object.keys(kinds).filter((id) => kinds[id].every(allowed));
  const current = available.includes(kind) ? kind : available[0];
  const tabs = available.filter((id) => id === current || !occasional.includes(id));
  const close = () => setQuickAddOpen(false);
  const done = () => { close(); refresh(); };
  return (
    <Modal open={Boolean(quickAddOpen)} onClose={close} title={t('quickAdd')}>
      {!current && <p className="text-sm text-muted">{t('common:ui.quickAddIsUnavailableInYourCurrentPlan')}</p>}
      {quickAddOpen && current && (
        <>
          {tabs.length > 1 && <Tabs className="mb-4" label={t('quickAdd')} value={current} onChange={setKind} options={tabs.map((id) => [id, t(`common:values.${id}`)])} />}
          <Suspense fallback={<Spinner />}>
            {current === 'task' && <TaskForm onDone={done} onCancel={close} />}
            {current === 'reminder' && <ReminderForm onDone={done} onCancel={close} />}
            {current === 'goal' && <GoalFields onSaved={refresh} onClose={close} />}
            {current === 'project' && <ResourceForm kind="projects" onSaved={refresh} onClose={close} />}
            {['expense', 'income', 'transfer'].includes(current) && <TransactionForm key={current} type={current} onDone={done} onCancel={close} />}
          </Suspense>
        </>
      )}
    </Modal>
  );
}
