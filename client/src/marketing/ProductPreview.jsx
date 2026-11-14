import { Bell, Check, CheckCircle2, House, Menu, Plus, Target, Wallet } from 'lucide-react';
import orbitMark from './assets/orbit-mark.webp';

// These values are illustrative and never come from a user account.
const sample = { tasks: 11, goals: 4, expenses: 5000, balance: 492000, goalProgress: 65 };

function DashboardSample({ copy, categories, metrics }) {
  return (
    <div className="orbit-preview-content">
      <strong className="orbit-preview-greeting">{copy.greeting}</strong>
      <div className="orbit-preview-metrics">
        {metrics.map(({ label, value, Icon }) => (
          <div className="orbit-preview-metric" key={label}>
            <Icon size="1em" />
            <bdi>{value}</bdi>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="orbit-preview-widgets">
        <div>
          <strong>{categories.tasks}</strong>
          <span className="orbit-preview-row">
            <Check size="1em" />
            {copy.sampleTask}
          </span>
        </div>
        <div>
          <strong>{categories.goals}</strong>
          <span className="orbit-preview-row">{copy.sampleGoal}</span>
          <div className="orbit-preview-progress">
            <span style={{ width: sample.goalProgress + '%' }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProductPreview({ copy, categories, language }) {
  const number = new Intl.NumberFormat(language);
  const money = new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'DZD',
    maximumFractionDigits: 0,
  });
  const metrics = [
    { label: categories.tasks, value: number.format(sample.tasks), Icon: CheckCircle2 },
    { label: categories.goals, value: number.format(sample.goals), Icon: Target },
    { label: copy.expenses, value: money.format(sample.expenses), Icon: Wallet },
    { label: copy.balance, value: money.format(sample.balance), Icon: Wallet },
  ];

  return (
    <div className="orbit-device-art" role="img" aria-label={copy.preview}>
      <svg className="orbit-device-decoration" viewBox="0 0 920 350" fill="none" aria-hidden="true">
        <path
          d="M40 287C-17 239 187 137 422 98c247-41 399-24 413 31 15 58-158 151-404 192-184 30-349 7-391-34Z"
          stroke="#B0DFF4"
          strokeWidth="3"
          strokeDasharray="5 11"
          strokeLinecap="round"
        />
        <path
          d="M100 155v-36m-18 18h36m714 109v-28m-14 14h28M740 59V34m-12 12h24"
          stroke="#F1A37C"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <circle cx="71" cy="256" r="9" fill="#8ACCEB" />
        <circle cx="871" cy="172" r="10" fill="#8ACCEB" />
        <circle cx="159" cy="88" r="6" fill="#8ACCEB" />
      </svg>
      <div className="orbit-device-desktop" aria-hidden="true">
        <div className="orbit-laptop">
          <div className="orbit-desktop-screen">
            <div className="orbit-preview-sidebar">
              <span className="orbit-preview-brand">
                <img src={orbitMark} alt="" width="20" height="20" loading="lazy" />
                Orbit
              </span>
              <span>
                <House size="1em" />
              </span>
              <span>
                <CheckCircle2 size="1em" />
                {categories.tasks}
              </span>
              <span>
                <Target size="1em" />
                {categories.goals}
              </span>
              <span>
                <Wallet size="1em" />
                {categories.money}
              </span>
              <span>
                <Bell size="1em" />
                {categories.reminders}
              </span>
            </div>
            <DashboardSample copy={copy} categories={categories} metrics={metrics} />
          </div>
        </div>
        <div className="orbit-laptop-base" />
      </div>
      <div className="orbit-device-phone" aria-hidden="true">
        <div className="orbit-preview-mobile-top">
          <Menu size="1.2em" />
          <span className="orbit-preview-brand">
            <img src={orbitMark} alt="" width="18" height="18" loading="lazy" />
            Orbit
          </span>
          <Bell size="1.1em" />
        </div>
        <DashboardSample copy={copy} categories={categories} metrics={metrics} />
        <div className="orbit-preview-mobile-nav">
          <House size="1.1em" />
          <CheckCircle2 size="1.1em" />
          <span>
            <Plus size="1.35em" />
          </span>
          <Wallet size="1.1em" />
          <Menu size="1.1em" />
        </div>
      </div>
    </div>
  );
}
