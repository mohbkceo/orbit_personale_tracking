import { telegramText as tr } from '../i18n/telegram.js';
import { escapeHtml } from './formatters.js';

export function dailyPlanText(tasks, settings, available) {
  if (!tasks.length) return '';
  let text = `\n\n${tr(settings, 'plannedToday')}`;
  for (const task of tasks) {
    const line = `\n${task.status === 'completed' ? '✓' : '•'} ${task.plannedTime ? task.plannedTime + ' ' : ''}${escapeHtml(task.title.replace(/\s+/g, ' '))}`;
    if (text.length + line.length + 2 > available)
      return text.length + 2 <= available ? text + '\n…' : '';
    text += line;
  }
  return text;
}
