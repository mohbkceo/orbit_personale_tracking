import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../utils/format.js';

/**
 * Contextual actions. `items` is a list of
 * { label, icon, onSelect, danger, disabled, href, separator }; falsy entries are skipped.
 * Rendered in a portal so list cards with clipped corners never cut it off.
 */
export function Menu({ items, label, children, trigger, className, align = 'end' }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState({ visibility: 'hidden' });
  const button = useRef(null);
  const menu = useRef(null);
  const id = useId();
  const entries = (items || []).filter(Boolean);

  useLayoutEffect(() => {
    if (!open || !menu.current) return undefined;
    const place = () => {
      const anchor = button.current.getBoundingClientRect();
      const size = menu.current.getBoundingClientRect();
      const rtl = document.documentElement.dir === 'rtl';
      const alignRight = (align === 'end') !== rtl;
      const left = alignRight ? anchor.right - size.width : anchor.left;
      const below = anchor.bottom + 4;
      setStyle({
        left: Math.max(8, Math.min(left, window.innerWidth - size.width - 8)),
        top: below + size.height > window.innerHeight - 8 ? Math.max(8, anchor.top - size.height - 4) : below,
      });
    };
    place();
    menu.current.querySelector('[role="menuitem"], button, a')?.focus({ preventScroll: true });
    const close = (event) => { if (!menu.current?.contains(event.target) && !button.current?.contains(event.target)) setOpen(false); };
    const dismiss = (event) => { if (!menu.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => { document.removeEventListener('pointerdown', close); window.removeEventListener('scroll', dismiss, true); window.removeEventListener('resize', dismiss); };
  }, [open, align]);
  useEffect(() => { if (!open) setStyle({ visibility: 'hidden' }); }, [open]);

  const onKey = (event) => {
    if (event.key === 'Escape') { event.stopPropagation(); event.nativeEvent.stopImmediatePropagation(); setOpen(false); button.current?.focus(); return; }
    if (event.key === 'Tab') { setOpen(false); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const list = [...menu.current.querySelectorAll('[role="menuitem"]:not(:disabled)')];
    const index = list.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
    list[next]?.focus();
  };
  return <>
    <button ref={button} type="button" className={className || 'icon-btn'} aria-label={label || t('common:panel.moreActions')} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={(event) => { event.stopPropagation(); setOpen((value) => !value); }}>
      {trigger || <MoreHorizontal size={18} />}
    </button>
    {open && createPortal(<div ref={menu} id={id} role="menu" aria-label={label || t('common:panel.moreActions')} className="menu" style={style} onKeyDown={onKey}>
      {children?.(() => setOpen(false))}
      {entries.map((item) => item.separator
        ? <div key={item.separator} role="separator" className="my-1 border-t border-border" />
        : <button key={item.label} type="button" role="menuitem" tabIndex={-1} disabled={item.disabled} className={cn('menu-item', item.danger && 'menu-item-danger')} onClick={() => { setOpen(false); button.current?.focus(); item.onSelect(); }}>
          {item.icon && <item.icon size={16} />}{item.label}
        </button>)}
    </div>, document.body)}
  </>;
}
