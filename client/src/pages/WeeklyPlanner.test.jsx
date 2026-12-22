// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n from '../i18n/index.js';
import { api, endpoints } from '../api/client.js';
import WeeklyPlanner from './WeeklyPlanner.jsx';
import { plannerToday, sunday, shiftDay } from '../../../shared/plannerDates.js';

const app = vi.hoisted(() => ({ settings: { timezone: 'Pacific/Honolulu' }, toast: vi.fn(), reward: vi.fn() }));
vi.mock('../context/useApp.js', () => ({ useApp: () => app }));
vi.mock('../api/client.js', () => ({
  api: { get: vi.fn(), patch: vi.fn() },
  endpoints: { create: vi.fn(), update: vi.fn(), list: vi.fn() },
}));

const week = sunday(plannerToday(app.settings.timezone));
const url = '/weekly-planner/' + week;
const task = { _id: 'a', title: 'Book flights', status: 'todo' };
const extra = { _id: 'b', title: 'Call the bank', status: 'todo' };
let plan;
beforeEach(async () => {
  await i18n.changeLanguage('en');
  plan = { week, focus: ['a'], slots: [{ task: 'a', day: 2, time: '10:00' }], reflection: '', tasks: [task] };
  api.get.mockImplementation(async (path) => ({ data: { ...plan, week: path.slice(-10) } }));
  api.patch.mockImplementation(async () => ({ data: plan }));
  endpoints.list.mockResolvedValue({ data: [task, extra] });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const button = (name) => screen.getByRole('button', { name });
const mount = async () => {
  render(
    <MemoryRouter>
      <WeeklyPlanner />
    </MemoryRouter>,
  );
  await screen.findByText('0/1 completed');
};
describe('Weekly Planner', () => {
  it('uses the account calendar and switches weeks without carrying work', async () => {
    await mount();
    expect(api.get).toHaveBeenCalledWith(url);
    const days = screen.getAllByRole('region');
    expect(days).toHaveLength(7);
    expect(days[0].getAttribute('aria-label')).toBe('Sunday');
    expect(days[6].getAttribute('aria-label')).toBe('Saturday');
    expect(document.querySelector('[aria-current=date] time').dateTime).toBe(plannerToday(app.settings.timezone));
    fireEvent.click(button('Next week'));
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/weekly-planner/' + shiftDay(week, 7)));
    fireEvent.click(button('This Week'));
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith(url));
    expect(api.patch).not.toHaveBeenCalled();
  });
  it('uses the existing completion and undo flow and refreshes both placements after an external edit', async () => {
    await mount();
    endpoints.create.mockImplementation(async () => {
      plan = { ...plan, tasks: [{ ...task, status: 'completed' }] };
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Complete task: Book flights' })[0]);
    await screen.findByText('1/1 completed');
    expect(endpoints.create).toHaveBeenCalledWith('tasks/a/execute', { action: 'done' });
    expect(screen.getAllByRole('button', { name: 'Reopen task: Book flights' })).toHaveLength(2);
    await waitFor(() => expect(app.toast).toHaveBeenCalled());
    expect(app.toast.mock.calls.at(-1)[2].label).toBe('Undo');
    plan = { ...plan, tasks: [task] };
    fireEvent(window, new StorageEvent('storage', { key: 'orbit-task-change' }));
    await screen.findByText('0/1 completed');
    expect(screen.getAllByRole('button', { name: 'Complete task: Book flights' })).toHaveLength(2);
  });
  it('selects a task inline and passes a day and optional time for a new one', async () => {
    await mount();
    fireEvent.click(button('Add a priority'));
    fireEvent.click(await screen.findByText(extra.title));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith(url, { action: 'focus', taskId: 'b' }));
    const add = screen.getAllByRole('button', { name: 'Add to Sunday' })[0];
    fireEvent.click(add);
    const form = within(await screen.findByRole('dialog'));
    fireEvent.change(form.getByRole('textbox'), { target: { value: ' Buy milk ' } });
    fireEvent.change(form.getByLabelText('Time (optional)'), { target: { value: '18:00' } });
    fireEvent.click(form.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith(url, {
        action: 'schedule',
        title: 'Buy milk',
        day: 0,
        time: '18:00',
      }),
    );
  });
  it('opens the previous week review, saves on blur and moves only on request', async () => {
    await mount();
    fireEvent.click(button('Previous week'));
    const input = await screen.findByLabelText('What could you improve next week?');
    fireEvent.change(input, { target: { value: 'Start earlier' } });
    fireEvent.blur(input);
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/weekly-planner/' + shiftDay(week, -7), {
        action: 'reflect',
        reflection: 'Start earlier',
      }),
    );
    expect(api.patch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getAllByRole('button', { name: 'Actions for Book flights' }).at(-1));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move to next week' }));
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/weekly-planner/' + shiftDay(week, -7), {
        action: 'move',
        taskId: 'a',
      }),
    );
  });
});
