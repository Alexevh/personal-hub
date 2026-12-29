// Aplica el tema antes del primer dibujo. La preferencia vive en IndexedDB; esto es solo un reflejo.
(function () {
  var theme = 'dark';
  try { theme = localStorage.getItem('personal-hub:theme') || 'dark'; } catch (e) { /* sin almacenamiento */ }
  if (theme === 'system') theme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
})();
