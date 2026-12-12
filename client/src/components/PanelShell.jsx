import { AppProvider } from '../context/AppContext.jsx';
import { Layout } from './Layout.jsx';
import { CapabilitiesProvider } from '../context/CapabilitiesProvider.jsx';
import { ConfirmProvider } from '../context/ConfirmProvider.jsx';
import { TelegramProvider } from '../context/TelegramProvider.jsx';

export default function PanelShell() {
  return (
    <AppProvider>
      <CapabilitiesProvider><TelegramProvider><ConfirmProvider><Layout /></ConfirmProvider></TelegramProvider></CapabilitiesProvider>
    </AppProvider>
  );
}
