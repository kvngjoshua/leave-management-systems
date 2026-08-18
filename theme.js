/**
 * Shared light/dark theme handling, included on every page.
 * Persists the choice in localStorage so it carries across pages and visits.
 * An inline snippet in each <head> also applies the saved theme before first
 * paint (see index.html/dashboard heads) so there is no flash of the wrong theme.
 */
(function () {
  var KEY = 'lms-theme';

  function getTheme() {
    try { return localStorage.getItem(KEY) || 'light'; } catch (e) { return 'light'; }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelectorAll('.theme-toggle').forEach(function (btn) {
      btn.textContent = theme === 'dark' ? '☀️' : '🌙';
      btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      btn.setAttribute('title', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    });
  }

  window.toggleTheme = function () {
    var next = getTheme() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); } catch (e) { /* ignore */ }
    applyTheme(next);
  };

  // Safe to call any time (e.g. again after layout.js injects the topbar button)
  window.initTheme = function () { applyTheme(getTheme()); };

  document.addEventListener('DOMContentLoaded', window.initTheme);
})();
