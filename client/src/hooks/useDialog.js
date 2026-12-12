import { useEffect, useRef } from 'react';

// Open dialogs, innermost last. Only the top one reacts to Escape and Tab.
const stack = [];
const focusable = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Escape to close, focus containment, focus return and scroll lock. */
export function useDialog(open, onClose) {
  const ref = useRef(null);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  // Read while rendering: by the time effects run, autoFocus has already moved focus inside.
  const returnRef = useRef(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) returnRef.current = document.activeElement;
  wasOpen.current = open;
  useEffect(() => {
    if (!open) return undefined;
    const id = {};
    stack.push(id);
    const returnTo = returnRef.current;
    const overflow = document.body.style.overflow;
    if (stack.length === 1) document.body.style.overflow = 'hidden';
    // An autofocused field has already taken focus; otherwise start at the dialog itself.
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });
    const onKey = (event) => {
      if (stack.at(-1) !== id) return;
      if (event.key === 'Escape') { event.stopPropagation(); closeRef.current(); return; }
      if (event.key !== 'Tab' || !ref.current) return;
      const items = [...ref.current.querySelectorAll(focusable)].filter((item) => item.offsetParent !== null);
      if (!items.length) return;
      const [first, last] = [items[0], items.at(-1)];
      const inside = ref.current.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === ref.current || !inside)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !inside)) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(id), 1);
      if (!stack.length) document.body.style.overflow = overflow;
      if (returnTo instanceof HTMLElement && returnTo.isConnected) returnTo.focus({ preventScroll: true });
    };
  }, [open]);
  return ref;
}
