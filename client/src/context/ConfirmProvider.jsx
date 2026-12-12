import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, ModalActions } from '../components/ui.jsx';
import { ConfirmContext } from './ConfirmContext.js';

export function ConfirmProvider({ children }) {
  const { t } = useTranslation();
  const [request, setRequest] = useState(null);
  const answer = useRef(null);
  const confirm = useCallback((options) => new Promise((resolve) => { answer.current?.(false); answer.current = resolve; setRequest({ ...options, open: true }); }), []);
  // Keep the copy while the dialog animates out.
  const settle = (value) => { answer.current?.(value); answer.current = null; setRequest((current) => ({ ...current, open: false })); };
  return <ConfirmContext.Provider value={confirm}>
    {children}
    <Modal open={Boolean(request?.open)} onClose={() => settle(false)} title={request?.title || ''} size="sm">
      {request?.message && <p className="text-sm leading-6 text-muted">{request.message}</p>}
      <ModalActions>
        <button type="button" className="btn-secondary" onClick={() => settle(false)}>{t('common:cancel')}</button>
        <button type="button" autoFocus className={request?.danger === false ? 'btn-primary' : 'btn-danger'} onClick={() => settle(true)}>{request?.action || t('common:delete')}</button>
      </ModalActions>
    </Modal>
  </ConfirmContext.Provider>;
}
