import { createContext, useContext } from 'react';

// Outside the panel (and in isolated tests) the browser's own dialog answers.
export const ConfirmContext = createContext(async ({ title, message }) => window.confirm([title, message].filter(Boolean).join('\n')));
/** `const confirm = useConfirm(); if (await confirm({ title, message, action })) …` */
export const useConfirm = () => useContext(ConfirmContext);
