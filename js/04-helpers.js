'use strict';

const lightPalettes = [
  { accent: '#3d6b5f', tint: '#edf5f0', border: '#d9e8df', label: 'FOUNDATIONS' },
  { accent: '#76603d', tint: '#f8f2e5', border: '#eee3cc', label: 'BROWSER & DOM' },
  { accent: '#6d588b', tint: '#f1edf8', border: '#e5ddf0', label: 'ASYNC & DATA' },
  { accent: '#476c87', tint: '#edf3f7', border: '#dce7ef', label: 'BROWSER APIs' },
  { accent: '#895841', tint: '#faf0e9', border: '#f0dfd2', label: 'YOUR NOTE' },
];

const darkPalettes = [
  { accent: '#8ec7b4', tint: '#243a32', border: '#38594b', label: 'FOUNDATIONS' },
  { accent: '#d5bb81', tint: '#3b3325', border: '#62543b', label: 'BROWSER & DOM' },
  { accent: '#bea4e0', tint: '#332c42', border: '#544467', label: 'ASYNC & DATA' },
  { accent: '#9abdd8', tint: '#273844', border: '#405d72', label: 'BROWSER APIs' },
  { accent: '#dfad97', tint: '#3c302b', border: '#654a3d', label: 'YOUR NOTE' },
];

function notePalette(note) {
  const palettes = document.documentElement.dataset.theme === 'dark' ? darkPalettes : lightPalettes;
  const tag = (note.tags[0] || '').toLowerCase();
  if (tag === 'javascript' || tag === 'basics') return palettes[0];
  if (tag === 'dom' || tag === 'events') return palettes[1];
  if (tag === 'async' || tag === 'api' || tag === 'patterns') return palettes[2];
  if (tag === 'browser' || tag === 'storage') return palettes[3];
  if (!tag) return palettes[4];
  const hash = Array.from(tag).reduce((total, char) => total + char.charCodeAt(0), 0);
  return { ...palettes[hash % palettes.length], label: 'YOUR NOTE' };
}

const iconPaths = {
  note: '<path d="M7 3h7l4 4v14H5V3h2Z"/><path d="M14 3v5h5M9 12h6M9 16h5"/>',
  code: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-14-2 18"/>',
  link: '<path d="m10 13 4-4m-5 7-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 0 2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  unlink: '<path d="m3 3 18 18M8 8l-4 4a4 4 0 0 0 6 6l2-2m0-8 2-2a4 4 0 0 1 6 6l-2 2M8 3v3M3 8h3m12 13v-3m3-2h-3"/>',
};

function icon(name) {
  const holder = document.createElement('span');
  holder.innerHTML = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (iconPaths[name] || iconPaths.note) + '</svg>';
  return holder.firstElementChild;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function colorElement(node, note) {
  const palette = notePalette(note);
  node.style.setProperty('--note-accent', palette.accent);
  node.style.setProperty('--note-tint', palette.tint);
  node.style.setProperty('--note-border', palette.border);
}

function getNote(id) {
  return state.notes.find((note) => note.id === id);
}

function pairKey(a, b) {
  return JSON.stringify([a, b].sort());
}

function connectedIds(id) {
  const ids = [];
  for (const connection of state.connections) {
    if (connection.source === id) ids.push(connection.target);
    else if (connection.target === id) ids.push(connection.source);
  }
  return ids;
}
function matches(note) {
  const query = state.query.trim().toLowerCase();
  const text = (note.title + ' ' + note.content).toLowerCase();
  const searchMatches = text.includes(query);
  const tagMatches = !state.tag || note.tags.some((tag) => {
    return tag.toLowerCase() === state.tag.toLowerCase();
  });
  return searchMatches && tagMatches;
}
function matchingNotes() {
  return state.notes.filter(matches);
}

function hasFilters() {
  return Boolean(state.query.trim() || state.tag);
}

function persist(message) {
  state.saved = storage.save(state);
  renderStorageStatus();
  if (!state.saved) toast('Your changes are in this tab, but browser storage is unavailable.', true);
  else if (message) toast(message);
}

function renderStorageStatus() {
  $('storage-status').textContent = state.saved ? 'All changes saved locally' : 'Changes are not saved';
  $('storage-status').classList.toggle('has-error', !state.saved);
}

function toast(message, error = false) {
  const notice = element('div', 'toast' + (error ? ' is-error' : ''), message);
  $('toast-region').append(notice);
  window.setTimeout(() => notice.remove(), error ? 6500 : 3400);
}

function parseTags(value) {
  const tags = [];
  for (const item of value.split(',')) {
    const tag = item.trim().replace(/^#+/, '');
    const duplicate = tags.some((saved) => saved.toLowerCase() === tag.toLowerCase());
    if (tag && !duplicate) tags.push(tag);
  }
  return tags;
}

function escapeHTML(value) {
  const text = document.createElement('span');
  text.textContent = String(value);
  return text.innerHTML.replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function renderTags(tags) {
  return tags.map((tag) => `<span class="tag"># ${escapeHTML(tag)}</span>`).join('');
}

function colorNotes(containerId) {
  $(containerId).querySelectorAll('[data-id]').forEach((card) => {
    const note = getNote(card.dataset.id);
    if (note) colorElement(card, note);
  });
}
