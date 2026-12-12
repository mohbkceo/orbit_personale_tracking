// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Tasks from './Tasks.jsx';
import { endpoints } from '../api/client.js';

const app = vi.hoisted(() => ({ settings: {}, toast: vi.fn(), reward: vi.fn() }));
vi.mock('../context/useApp.js', () => ({ useApp: () => app }));
vi.mock('../context/CapabilitiesContext.js', () => ({ useCapabilities: () => ({ allowed: (key) => key !== 'daily-focus' }) }));
vi.mock('../api/client.js', () => ({ api: {}, endpoints: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() } }));

const day = (offset) => { const date = new Date(); date.setDate(date.getDate() + offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T00:00:00.000Z`; };
const task = (title, dueDate, extra) => ({ _id: title, title, dueDate, status: 'todo', priority: 'medium', category: 'Work', ...extra });
beforeEach(() => {
  endpoints.list.mockResolvedValue({ data: [task('Pay rent', day(-1)), task('Call bank', day(0)), task('Trip', day(9)), task('Someday', null)], pagination: { page: 1, pages: 1 } });
  endpoints.create.mockResolvedValue({ data: { _id: 'new' } }); endpoints.update.mockResolvedValue({ data: {} });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const mount = (path = '/panel/tasks') => render(<MemoryRouter initialEntries={[path]}><Tasks /></MemoryRouter>);
const requests = () => endpoints.list.mock.calls.map(([, params]) => params);

describe('Tasks page', () => {
  it('groups open tasks by when they need attention', async () => {
    mount();
    await screen.findByText('Pay rent');
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Overdue', 'Today', 'Upcoming', 'No date']);
  });
  it('asks the server again when the view or the search changes', async () => {
    mount();
    await screen.findByText('Pay rent');
    fireEvent.click(screen.getByRole('button', { name: 'Completed' }));
    await waitFor(() => expect(requests().at(-1)).toMatchObject({ view: 'completed', page: 1 }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Search tasks' }), { target: { value: 'rent' } });
    await waitFor(() => expect(requests().at(-1)).toMatchObject({ view: 'completed', search: 'rent' }));
    expect(requests()).toHaveLength(3);
  });
  it('completes a task in one click and offers to undo it', async () => {
    mount();
    await screen.findByText('Pay rent');
    fireEvent.click(screen.getByRole('button', { name: 'Complete task: Pay rent' }));
    await waitFor(() => expect(endpoints.create).toHaveBeenCalledWith('tasks/Pay rent/execute', { action: 'done' }));
    await waitFor(() => expect(app.toast).toHaveBeenCalled());
    const undo = app.toast.mock.calls.at(-1)[2];
    expect(undo.label).toBe('Undo');
    undo.onSelect();
    await waitFor(() => expect(endpoints.update).toHaveBeenCalledWith('tasks', 'Pay rent', { status: 'todo' }));
  });
  it('adds a task for today from its title alone', async () => {
    mount();
    const input = await screen.findByRole('textbox', { name: 'Add a task for today' });
    fireEvent.change(input, { target: { value: ' Buy milk ' } });
    fireEvent.submit(input.closest('form'));
    await waitFor(() => expect(endpoints.create).toHaveBeenCalledWith('tasks', { title: 'Buy milk', dueDate: day(0).slice(0, 10) }));
  });
  it('opens on every task when a search result points here', async () => {
    mount('/panel/tasks?q=rent');
    await waitFor(() => expect(requests()[0]).toMatchObject({ view: undefined, search: 'rent' }));
  });
});
