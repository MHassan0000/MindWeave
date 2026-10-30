'use strict';

const themeStorage = {
  load() {
    try {
      const theme = window.localStorage.getItem(THEME_KEY);
      return theme === 'light' || theme === 'dark' ? theme : null;
    } catch (error) {
      return null;
    }
  },

  save(theme) {
    try {
      window.localStorage.setItem(THEME_KEY, theme);
      return true;
    } catch (error) {
      return false;
    }
  },
};

let themePreference = themeStorage.load();

function applyTheme(theme, updateInterface = true){
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',
    theme === 'dark' ? '#171e1c' : '#f7f8f5');
  if (!updateInterface) return;
  syncThemeButton();
  document.querySelectorAll('.graph-node, .sidebar-note, .note-list-card, .connected-note')
    .forEach((node) => {
      const id = node.dataset.id || node.querySelector('[data-id]')?.dataset.id;
      const note = getNote(id);
      if (note) colorElement(node, note);
    });
  const selected = getNote(state.selectedId);
  if (selected) colorElement($('detail-view'), selected);
}

function syncThemeButton() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const button = $('theme-toggle');
  button.setAttribute('aria-pressed', String(dark));
  const nextTheme = dark ? 'light' : 'dark';
  const label = 'Switch to ' + nextTheme + ' mode';
  button.setAttribute('aria-label', label);
  button.title = label;
  $('theme-toggle-icon').querySelector('use').setAttribute('href', dark ? '#icon-sun' : '#icon-moon');
}

function toggleTheme() {
  themePreference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(themePreference);
  if (!themeStorage.save(themePreference)) {
    toast('Theme changed for this tab. Your browser could not save the preference.', true);
  }
}

applyTheme(themePreference || (systemThemeQuery.matches ? 'dark' : 'light'), false);

