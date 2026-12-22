import {
  Bell, BookOpenText, CalendarCheck2, CalendarDays, CalendarRange, ContactRound, CreditCard,
  FolderKanban, Goal, HandCoins, House, RefreshCw, Sparkles, ArrowLeftRight, WalletCards,
} from 'lucide-react';

// [feature key, path, icon, alternatives]. The feature key is also the label key
// in the `navigation` namespace. Alternatives are other gated routes the same
// link covers: Expenses and Income live as tabs inside Transactions, so the link
// opens whichever of the three the plan includes.
const money = [['transactions', '/panel/money/transactions'], ['expenses', '/panel/money/expenses'], ['income', '/panel/money/income']];
export const navigationGroups = [
  { key: 'home', links: [['dashboard', '/panel', House]] },
  { key: 'productivity', links: [['tasks', '/panel/tasks', CalendarCheck2], ['planner', '/panel/weekly-planner', CalendarRange], ['goals', '/panel/planning/goals', Goal], ['reminders', '/panel/reminders', Bell], ['projects', '/panel/personal/projects', FolderKanban]] },
  { key: 'finances', links: [['transactions', '/panel/money/transactions', ArrowLeftRight, money], ['accounts', '/panel/money/accounts', WalletCards], ['debts', '/panel/money/debts', HandCoins], ['bills', '/panel/planning/bills', CreditCard], ['subscriptions', '/panel/planning/subscriptions', RefreshCw]] },
  { key: 'discover', links: [['events', '/panel/events', CalendarDays]] },
  // Older sections stay reachable for people who can use them, and are never advertised otherwise.
  { key: 'personal', onlyAllowed: true, links: [['notes', '/panel/personal/notes', BookOpenText], ['habits', '/panel/personal/habits', Sparkles], ['contacts', '/panel/personal/contacts', ContactRound]] },
];

/** Resolve plan access for one link: where it goes, whether it is locked or hidden. */
export function resolveLink([key, path, icon, alternatives], decision, onlyAllowed = false) {
  const featureKey = key === 'planner' ? 'tasks' : key;
  const open = (alternatives || [[featureKey, path]]).find(([feature]) => decision(feature)?.allowed);
  const access = decision(featureKey);
  const locked = Boolean(access) && !open;
  return {
    key, icon, path: open?.[1] || path, locked,
    paths: (alternatives || [[key, path]]).map(([, value]) => value),
    hidden: onlyAllowed ? !open : locked && access.presentation?.visibleWhenLocked === false,
  };
}
export const visibleGroups = (decision) => navigationGroups
  .map((group) => ({ ...group, links: group.links.map((link) => resolveLink(link, decision, group.onlyAllowed)).filter((link) => !link.hidden) }))
  .filter((group) => group.links.length);
