/* HabitFlow — applies the saved theme before first paint to avoid a light/dark flash. */
(function () {
  var pref = 'system';
  try { pref = localStorage.getItem('habitflow:theme') || 'system'; } catch (e) { /* storage blocked */ }
  if (pref !== 'light' && pref !== 'dark') {
    pref = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', pref);
})();
