import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Goal, PiggyBank, Plus, TriangleAlert } from 'lucide-react';
import { goalProgressType } from '../../../shared/goalProgress.js';
import { endpoints } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { useData } from '../hooks/useData.js';
import { Banner, EmptyState, ErrorState, PageHeader, SkeletonRows, StatusBadge, Tabs } from '../components/ui.jsx';
import { GoalForm } from '../components/goals/GoalForm.jsx';
import { GoalSummary } from '../components/goals/GoalSummary.jsx';
import { GoalDetail } from '../components/goals/GoalDetail.jsx';
import { SavingsForm } from '../components/goals/SavingsForm.jsx';

/** The next bit of progress, recorded without opening the goal. */
function ProgressAction({ goal, busy, onStep, onComplete, onSave }) {
  const { t } = useTranslation();
  const { allowed } = useCapabilities();
  if (goal.status !== 'active') return null;
  const type = goalProgressType(goal);
  const next = goal.steps?.find((step) => !step.completed);
  if (type === 'steps') {
    return next ? (
      <button type="button" className="flex w-full min-w-0 items-center gap-2.5 text-start text-sm" disabled={busy} onClick={() => onStep(goal, next)} aria-label={t('goals:unified.completeStep', { title: next.title })}>
        <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded border-[1.5px] border-text/40" />
        <span className="truncate">{next.title}</span>
      </button>
    ) : null;
  }
  if (type === 'money') {
    return allowed('accounts') && allowed('transactions') ? <button type="button" className="btn-secondary btn-sm" onClick={() => onSave(goal)}><PiggyBank size={15} />{t('goals:ui.addContribution')}</button> : null;
  }
  return <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => onComplete(goal)}><Check size={15} />{t('goals:panel.markComplete')}</button>;
}

export default function Goals() {
  const { t } = useTranslation();
  const { settings, toast, reward } = useApp();
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(null);
  const [busy, setBusy] = useState(null);
  const [filter, setFilter] = useState('all');
  const { data, loading, error, reload } = useData(() => endpoints.list('goals'), 'goals');
  const items = data?.data || [];
  const selected = items.find((item) => item._id === params.get('goal'));
  const rank = { active: 0, paused: 1, completed: 2, cancelled: 3 };
  const visible = items.filter((item) => filter === 'all' || item.status === filter).sort((a, b) => (rank[a.status] ?? 0) - (rank[b.status] ?? 0));
  const close = () =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('goal');
        next.delete('add');
        return next;
      },
      { replace: true },
    );
  async function progress(goal, request) {
    setBusy(goal._id);
    try {
      const response = await request();
      if (response.data?.status === 'completed') reward('GOAL_COMPLETED');
      await reload();
    } catch (failure) {
      toast(failure.message, 'error');
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <PageHeader
        title={t('navigation:goals')}
        actions={
          <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
            <Plus size={16} />
            {t('goals:unified.addGoal')}
          </button>
        }
      />
      {data?.migration?.errors?.length > 0 && <div className="mb-4"><Banner tone="warning" icon={TriangleAlert}>{t('goals:unified.migrationReview')}</Banner></div>}
      {items.length > 0 && <Tabs className="mb-3" label={t('goals:unified.filterGoals')} value={filter} onChange={setFilter} options={['all', 'active', 'completed'].map((value) => [value, t(`goals:unified.filters.${value}`)])} />}
      {loading ? (
        <div className="panel"><SkeletonRows rows={4} /></div>
      ) : error ? (
        <div className="panel"><ErrorState icon={Goal} title={t('goals:unified.unavailable')} error={error} onRetry={reload} /></div>
      ) : visible.length ? (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((goal) => (
            <article key={goal._id} className="panel flex min-w-0 flex-col transition-colors hover:border-text/25">
              <button type="button" className="flex min-w-0 flex-1 flex-col items-stretch gap-3 rounded-[inherit] p-4 text-start" onClick={() => setParams({ goal: goal._id })}>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="line-clamp-2 min-w-0 break-words font-display text-[15px] font-semibold">{goal.title}</h2>
                  {goal.status !== 'active' && <StatusBadge tone={goal.status === 'completed' ? 'success' : 'neutral'}>{goal.status}</StatusBadge>}
                </div>
                <GoalSummary goal={goal} currency={settings.defaultCurrency} />
              </button>
              <div className="px-4 pb-4 empty:hidden">
                <ProgressAction
                  goal={goal}
                  busy={busy === goal._id}
                  onSave={setSaving}
                  onComplete={(item) => progress(item, () => endpoints.update('goals', item._id, { status: 'completed' }))}
                  onStep={(item, step) => progress(item, () => endpoints.update(`goals/${item._id}/steps`, step._id, { completed: true }))}
                />
              </div>
            </article>
          ))}
        </section>
      ) : (
        <div className="panel"><EmptyState icon={Goal} title={t('goals:unified.noGoals')} description={items.length ? undefined : t('goals:sections.goals.description')} /></div>
      )}
      {(adding || params.has('add')) && (
        <GoalForm
          onClose={() => {
            setAdding(false);
            close();
          }}
          onSaved={reload}
        />
      )}
      {saving && <SavingsForm goal={saving} onClose={() => setSaving(null)} onSaved={reload} />}
      {selected && !adding && !params.has('add') && (
        <GoalDetail
          key={selected._id}
          initialGoal={selected}
          onClose={close}
          onSaved={reload}
          currency={settings.defaultCurrency}
        />
      )}
    </>
  );
}
