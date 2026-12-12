export const defaults = Object.freeze({ mode: 'system', preset: 'orbit', density: 'comfortable', radius: 'soft', motion: 'full', personality: 'balanced' });

export const tokenNames = ['canvas','surface','surface-alt','text','muted','primary','primary-hover','primary-text','accent','border','success','warning','danger','sidebar','sidebar-text','sidebar-muted','sidebar-hover','sidebar-selected','hover','selected'];

// Presets share neutral surfaces and change the accent, selection and data colors.
const presets = {
  orbit: { light: '#bd4d16', dark: '#ff945f', accent: '#ff6b25' },
  graphite: { light: '#465b6b', dark: '#adc4d2' },
  ocean: { light: '#176d9a', dark: '#78c6eb' },
  sage: { light: '#39704f', dark: '#9bd4ac' },
  sand: { light: '#93652e', dark: '#e3be83' },
  'rose-quartz': { light: '#a25472', dark: '#e8a9c2' },
  lavender: { light: '#6c5caa', dark: '#bab0f2' },
  peach: { light: '#a95136', dark: '#f1ae94' },
};

function mix(first, second, portion) {
  const channel = (hex, offset) => parseInt(hex.slice(offset, offset + 2), 16);
  return `#${[1, 3, 5].map((offset) => Math.round(channel(first, offset) * (1 - portion) + channel(second, offset) * portion).toString(16).padStart(2, '0')).join('')}`;
}

function palette(primary, dark, accent = primary) {
  // Page and navigation sit on a quiet grey; content is the only white surface.
  const canvas = dark ? '#14171b' : '#f4f5f6';
  const surface = dark ? '#1d2126' : '#ffffff';
  const text = dark ? '#edf0f3' : '#15181d';
  const border = dark ? '#333a42' : '#e1e4e8';
  const soft = mix(surface, accent, dark ? .13 : .07);
  const sidebar = dark ? '#101317' : '#eceef0';
  return [
    canvas, surface, dark ? '#252a30' : '#f6f7f8', text, dark ? '#a4adb8' : '#5f6977',
    primary, mix(primary, dark ? '#ffffff' : '#15181d', dark ? .13 : .14), dark ? '#171b20' : '#ffffff', accent,
    border, dark ? '#6fc49a' : '#20754c', dark ? '#e7ba70' : '#925c18', dark ? '#ec8994' : '#b94050',
    sidebar, text, dark ? '#a4adb8' : '#55606e',
    dark ? '#1c2025' : '#e2e5e8', dark ? '#272d34' : '#ffffff', dark ? '#292f36' : '#f2f4f5', soft,
  ];
}

export const themes = Object.freeze(Object.fromEntries(Object.entries(presets).map(([key, preset]) => [key, {
  light: palette(preset.light, false, preset.accent), dark: palette(preset.dark, true),
}])));

const recommendations = { MALE: ['orbit','graphite','ocean','sand'], FEMALE: ['sage','rose-quartz','lavender','peach'] };
export function recommendedThemes(gender) { return recommendations[gender] || ['orbit','sage','ocean','graphite']; }
export function orderedThemes(gender) {
  const recommended = recommendedThemes(gender);
  return [...recommended, ...Object.keys(themes).filter((key) => !recommended.includes(key))];
}
export function normalizeAppearance(value, legacyTheme) {
  return { ...defaults, ...(value || {}), mode: value?.mode || legacyTheme || defaults.mode };
}
export function isDarkMode(mode, media = window.matchMedia('(prefers-color-scheme: dark)')) {
  return mode === 'dark' || (mode === 'system' && media.matches);
}
function rgb(hex) { return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)).join(' '); }
export function themeVariables(preset, dark = false) {
  const colors = (themes[preset] || themes.orbit)[dark ? 'dark' : 'light'];
  return Object.fromEntries(tokenNames.map((name, index) => [`--color-${name}`, rgb(colors[index])]));
}
export function previewStyle(preset, dark = false) { return themeVariables(preset, dark); }
export function paletteColor(preset, dark, token) {
  return (themes[preset] || themes.orbit)[dark ? 'dark' : 'light'][tokenNames.indexOf(token)];
}
export function applyAppearance(appearance, media) {
  const root = document.documentElement;
  const dark = isDarkMode(appearance.mode, media);
  root.classList.toggle('dark', dark);
  root.dataset.preset = appearance.preset;
  root.dataset.personality = appearance.personality;
  root.dataset.density = appearance.density;
  root.dataset.radius = appearance.radius;
  root.dataset.motion = appearance.motion;
  for (const [key, value] of Object.entries(themeVariables(appearance.preset, dark))) root.style.setProperty(key, value);
}
// Leaving the panel hands styling back to the stylesheet defaults, so public
// pages never inherit a personal theme or the system's dark mode.
export function clearAppearance() {
  const root = document.documentElement;
  root.classList.remove('dark');
  for (const key of ['preset', 'personality', 'density', 'radius', 'motion']) delete root.dataset[key];
  for (const name of tokenNames) root.style.removeProperty(`--color-${name}`);
}
