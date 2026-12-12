import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { endpoints } from '../../api/client.js';
import { useApp } from '../../context/useApp.js';
import { displayValue } from '../../utils/format.js';
import { ModalActions } from '../ui.jsx';

// [field, input type or options]
const fieldsOf = {
  contacts: [['name', 'text'], ['phone', 'tel'], ['email', 'email'], ['telegram', 'text'], ['notes', 'textarea']],
  projects: [['name', 'text'], ['description', 'textarea'], ['status', ['active', 'planned', 'on_hold', 'completed', 'cancelled']], ['targetDate', 'date']],
  notes: [['title', 'text'], ['content', 'textarea']],
  habits: [['name', 'text'], ['frequency', ['daily', 'weekdays', 'weekly']], ['target', 'number']],
};
const fieldLabel = (kind, key) => kind === 'projects' && key === 'name' ? 'projectName' : kind === 'habits' && key === 'name' ? 'habitName' : key;

/** Create a project, note, habit or contact. */
export function ResourceForm({ kind, onClose, onSaved }) {
  const { t } = useTranslation();
  const { toast } = useApp();
  const fields = fieldsOf[kind];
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
