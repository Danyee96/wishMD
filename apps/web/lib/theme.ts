export const themeKey = 'wishmd-theme';
export const systemQuery = '(prefers-color-scheme: dark)';

export const themeScript = `(() => {
  let preference;
  try { preference = localStorage.getItem(${JSON.stringify(themeKey)}); } catch {}
  document.documentElement.dataset.theme = preference === 'light' || preference === 'dark'
    ? preference : (matchMedia(${JSON.stringify(systemQuery)}).matches ? 'dark' : 'light');
})();`;
