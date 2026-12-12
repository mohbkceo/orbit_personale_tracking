import { describe, expect, it } from 'vitest';
import { visibleGroups } from './navigation.js';

const decide = (allowed, hidden = []) => (key) => ({ allowed: allowed.includes(key), presentation: { visibleWhenLocked: !hidden.includes(key) } });
const links = (decision) => Object.fromEntries(visibleGroups(decision).map((group) => [group.key, group.links.map((link) => link.key)]));
const find = (decision, key) => visibleGroups(decision).flatMap((group) => group.links).find((link) => link.key === key);

describe('panel navigation', () => {
  it('shows locked sections unless the administrator hides them', () => {
    expect(find(decide(['tasks']), 'goals').locked).toBe(true);
    expect(find(decide(['tasks'], ['goals']), 'goals')).toBeUndefined();
  });
  it('never advertises Notes, Habits or Contacts to people who cannot use them', () => {
    expect(links(decide(['tasks'])).personal).toBeUndefined();
    expect(links(decide(['notes'])).personal).toEqual(['notes']);
  });
  it('reaches Expenses and Income through one Transactions link', () => {
    const keys = Object.values(links(decide(['transactions', 'expenses', 'income']))).flat();
    expect(keys).not.toContain('expenses');
    expect(find(decide(['transactions']), 'transactions')).toMatchObject({ path: '/panel/money/transactions', locked: false });
    expect(find(decide(['expenses']), 'transactions')).toMatchObject({ path: '/panel/money/expenses', locked: false });
    expect(find(decide([]), 'transactions')).toMatchObject({ path: '/panel/money/transactions', locked: true });
  });
});
