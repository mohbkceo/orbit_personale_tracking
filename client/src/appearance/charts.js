// Data colours are fixed: they identify a series, so they do not follow the personal
// theme (a green theme would paint income and spending alike). Both sets were checked
// for colour-blind separation and contrast on the panel surface, in this order.
const palettes = {
  light: { income: '#0f9d84', expenses: '#e8590c', completed: '#0f9d84', created: '#257de0', slices: ['#e8590c', '#257de0', '#0f9d84', '#6a4ce2', '#d99500'], other: '#98a1ad', grid: '#e9ecef', axis: '#5f6977', surface: '#ffffff', cursor: '#f2f4f5' },
  dark: { income: '#14a88d', expenses: '#e76624', completed: '#14a88d', created: '#338ced', slices: ['#e76624', '#338ced', '#14a88d', '#9887ef', '#d28e05'], other: '#6b7480', grid: '#2e343b', axis: '#a4adb8', surface: '#1d2126', cursor: '#292f36' },
};
export const chartPalette = (dark) => palettes[dark ? 'dark' : 'light'];
