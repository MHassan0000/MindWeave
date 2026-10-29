/* MindWeave: local storage, note operations, rendering, and events. No dependencies. */
(() => {
  'use strict';

  const STORAGE_KEY = 'mindweave.workspace.v1';
  const THEME_KEY = 'mindweave.theme.v1';
  const NODE_WIDTH = 224;
  const NODE_HEIGHT = 158;
  const BASE_WIDTH = 1040;
  const BASE_HEIGHT = 740;
  const GRAPH_TOP_INSET = 36;
  const GRAPH_BOTTOM_INSET = 56;
  const $ = (id) => document.getElementById(id);
  const mobileQuery = window.matchMedia('(max-width: 700px)');
  const sidebarQuery = window.matchMedia('(max-width: 1000px)');
  const systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');

  const state = {
    notes: [],
    connections: [],
    selectedId: null,
    editingId: null,
    formMode: null,
    formOriginal: '',
    query: '',
    tag: '',
    view: mobileQuery.matches ? 'list' : 'graph',
    connectingFromId: null,
    zoom: 1,
    worldWidth: BASE_WIDTH,
    worldHeight: BASE_HEIGHT,
    autoFit: true,
    sidebarOpen: false,
    saved: true,
    drag: null,
    returnFocus: null,
  };

  // Appearance has its own preference, separate from the saved workspace.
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

  function applyTheme(theme, updateInterface = true) {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',
      theme === 'dark' ? '#171e1c' : '#f7f8f5');
    if (!updateInterface) return;
    syncThemeButton();
    // Recolor the existing elements without rebuilding the form or graph.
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
    button.setAttribute('aria-label', 'Switch to ' + (dark ? 'light' : 'dark') + ' mode');
    button.title = button.getAttribute('aria-label');
    $('theme-toggle-icon').querySelector('use').setAttribute('href', dark ? '#icon-sun' : '#icon-moon');
  }

  function toggleTheme() {
    themePreference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(themePreference);
    if (!themeStorage.save(themePreference)) {
      toast('Theme changed for this tab. Your browser could not save the preference.', true);
    }
  }

  // This runs in the head, before the page is painted, to avoid a theme flash.
  applyTheme(themePreference || (systemThemeQuery.matches ? 'dark' : 'light'), false);

  // Replace this adapter when a backend is added. The interface does not access
  // localStorage directly, and a failed write never discards in-memory work.
  const storage = {
    load() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw === null) return { kind: 'missing' };
        const saved = JSON.parse(raw);
        if (!saved || !Array.isArray(saved.notes) || !Array.isArray(saved.connections)) {
          throw new Error('Invalid workspace');
        }
        const seen = new Set();
        const notes = saved.notes.map((note) => {
          if (!note || typeof note.id !== 'string' || seen.has(note.id) ||
              typeof note.title !== 'string' || !note.title.trim() ||
              typeof note.content !== 'string' || !Array.isArray(note.tags) ||
              !note.tags.every((tag) => typeof tag === 'string') ||
              !Number.isFinite(note.x) || !Number.isFinite(note.y)) {
            throw new Error('Invalid note');
          }
          seen.add(note.id);
          return { ...note, x: Math.max(20, note.x), y: Math.max(20, note.y) };
        });
        const pairs = new Set();
        const connections = saved.connections.filter((connection) => {
          if (!connection || !seen.has(connection.source) || !seen.has(connection.target) ||
              connection.source === connection.target) return false;
          const key = pairKey(connection.source, connection.target);
          if (pairs.has(key)) return false;
          pairs.add(key);
          return true;
        }).map(({ source, target }) => ({ source, target }));
        return { kind: 'saved', data: { notes, connections } };
      } catch (error) {
        return { kind: 'error' };
      }
    },
    save(workspace) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
          version: 1, notes: workspace.notes, connections: workspace.connections,
        }));
        return true;
      } catch (error) {
        return false;
      }
    },
  };

  function demonstrationWorkspace() {
    const createdAt = new Date().toISOString();
    return {
      notes: [
        {
          id: 'fundamentals',
          title: 'JavaScript Fundamentals',
          content: 'The building blocks of JavaScript: variables, data types, operators, and functions.\n\nUse const by default and let when a value needs to change. Practice breaking a problem into small functions, each with one clear job.\n\nA strong foundation makes every new concept easier to connect.',
          tags: ['javascript', 'basics'],
          x: 398,
          y: 244,
          createdAt,
        },
        {
          id: 'dom',
          title: 'DOM Manipulation',
          content: 'The DOM represents a web page as a tree of objects. Select elements with querySelector, update their textContent, and use classList to change how they look.\n\nCreate elements with document.createElement and append them to the page. Keep user-provided content safe by rendering it as text.',
          tags: ['dom', 'javascript'],
          x: 86,
          y: 72,
          createdAt,
        },
        {
          id: 'events',
          title: 'Events',
          content: 'Events turn a static page into an interactive experience. Use addEventListener to respond to clicks, keyboard input, and form submissions.\n\nThe event object tells you what happened. Event delegation lets a parent handle events from many children, including elements created later.',
          tags: ['events', 'dom'],
          x: 708,
          y: 76,
          createdAt,
        },
        {
          id: 'async',
          title: 'Asynchronous JavaScript',
          content: 'Some tasks take time: requesting data, reading files, or waiting for a timer. Asynchronous code lets the rest of the page keep responding while those tasks finish.\n\nThe event loop coordinates when callbacks run. Use async and await to make promise-based code easier to read.',
          tags: ['async', 'javascript'],
          x: 726,
          y: 341,
          createdAt,
        },
        {
          id: 'promises',
          title: 'Promises',
          content: 'A promise represents a value that may become available later. It can be pending, fulfilled, or rejected.\n\nChain .then() for successful results and .catch() for errors, or use await inside an async function. Promise.all is useful when independent requests can run together.',
          tags: ['async', 'patterns'],
          x: 449,
          y: 545,
          createdAt,
        },
        {
          id: 'fetch',
          title: 'Fetch API',
          content: 'Use fetch() to request data from a server. It returns a promise containing a Response.\n\nCheck response.ok before reading response.json(). Handle network failures and HTTP errors so the interface can give useful feedback.\n\nTry fetching a small JSON file and displaying the results in the DOM.',
          tags: ['api', 'async'],
          x: 118,
          y: 532,
          createdAt,
        },
        {
          id: 'storage',
          title: 'Local Storage',
          content: 'localStorage keeps small amounts of data in the browser across refreshes. Values are strings, so use JSON.stringify to save objects and JSON.parse to restore them.\n\nKeep storage access in a separate function and wrap it in try/catch. Storage may be unavailable or full. Never store passwords or sensitive information here.',
          tags: ['browser', 'storage'],
          x: 70,
          y: 298,
          createdAt,
        },
      ],
      connections: [
        { source: 'fundamentals', target: 'dom' },
        { source: 'fundamentals', target: 'events' },
        { source: 'fundamentals', target: 'async' },
        { source: 'fundamentals', target: 'storage' },
        { source: 'dom', target: 'events' },
        { source: 'dom', target: 'storage' },
        { source: 'async', target: 'promises' },
        { source: 'promises', target: 'fetch' },
        { source: 'fetch', target: 'storage' },
      ],
    };
  }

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
    // Only constant, application-owned SVG paths enter this HTML string.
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
    return state.connections.filter((edge) => edge.source === id || edge.target === id)
      .map((edge) => edge.source === id ? edge.target : edge.source);
  }
  function matches(note) {
    const query = state.query.trim().toLowerCase();
    return (!query || (note.title + ' ' + note.content).toLowerCase().includes(query)) &&
      (!state.tag || note.tags.some((tag) => tag.toLowerCase() === state.tag.toLowerCase()));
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

  // Note operations mutate the workspace, then refresh only the necessary UI.
  function parseTags(value) {
    const seen = new Set();
    return value.split(',').map((tag) => tag.trim().replace(/^#+/, '')).filter((tag) => {
      if (!tag || seen.has(tag.toLowerCase())) return false;
      seen.add(tag.toLowerCase());
      return true;
    });
  }

  function formSnapshot() {
    return JSON.stringify([$('note-title').value, $('note-content').value, $('note-tags').value]);
  }
  function canLeaveForm() {
    return !state.formMode || formSnapshot() === state.formOriginal ||
      window.confirm('Discard your unsaved changes?');
  }

  function rememberFocus() {
    const active = document.activeElement;
    if ($('inspector').contains(active)) return;
    const region = ['sidebar-notes', 'list-notes', 'graph-nodes'].find((id) => $(id).contains(active));
    state.returnFocus = { element: active, region, noteId: active.closest('[data-id]')?.dataset.id };
  }

  function restoreFocus() {
    const previous = state.returnFocus;
    const replacement = previous?.region && [...$(previous.region).querySelectorAll('[data-id]')]
      .find((node) => node.dataset.id === previous.noteId);
    const target = replacement || (previous?.element?.isConnected ? previous.element : $('new-note'));
    if (!target.closest('[hidden]') && !target.closest('[inert]')) target.focus({ preventScroll: true });
    else $('new-note').focus({ preventScroll: true });
  }

  function openInspector() {
    $('inspector').hidden = false;
    $('inspector').classList.add('is-open');
    $('app').classList.add('inspector-open');
    updateDrawerAccessibility();
    scheduleFit();
  }

  function selectNote(id, { focus = true } = {}) {
    if (state.connectingFromId) { createConnection(id); return; }
    if (!getNote(id) || !canLeaveForm()) return;
    rememberFocus();
    state.selectedId = id;
    state.formMode = null;
    state.editingId = null;
    closeSidebar(false);
    openInspector();
    render();
    if (focus) $('inspector-close').focus({ preventScroll: true });
  }

  function closeInspector() {
    if (!canLeaveForm()) return false;
    cancelConnection(false);
    state.formMode = null;
    state.editingId = null;
    state.selectedId = null;
    $('inspector').hidden = true;
    $('inspector').classList.remove('is-open');
    $('app').classList.remove('inspector-open');
    render();
    restoreFocus();
    scheduleFit();
    return true;
  }

  function beginNoteForm(id = null) {
    if (!canLeaveForm()) return;
    const note = id ? getNote(id) : null;
    if (id && !note) return;
    cancelConnection(false);
    rememberFocus();
    state.formMode = note ? 'edit' : 'create';
    state.editingId = id;
    if (note) state.selectedId = id;
    closeSidebar(false);
    openInspector();
    $('note-title').value = note?.title || '';
    $('note-content').value = note?.content || '';
    $('note-tags').value = note?.tags.join(', ') || '';
    $('title-error').hidden = true;
    $('note-title').removeAttribute('aria-invalid');
    state.formOriginal = formSnapshot();
    renderInspector();
    $('note-title').focus({ preventScroll: true });
  }

  function nextPosition() {
    for (let row = 0; row < 40; row += 1) {
      for (let column = 0; column < 4; column += 1) {
        const position = { x: 42 + column * 246, y: 45 + row * 188 };
        if (!state.notes.some((note) => Math.abs(note.x - position.x) < NODE_WIDTH + 12 &&
            Math.abs(note.y - position.y) < NODE_HEIGHT + 12)) return position;
      }
    }
    return { x: 42, y: state.worldHeight + 30 };
  }

  function saveNote(event) {
    event.preventDefault();
    const title = $('note-title').value.trim();
    if (!title) {
      $('title-error').hidden = false;
      $('note-title').setAttribute('aria-invalid', 'true');
      $('note-title').focus();
      return;
    }
    const existing = getNote(state.editingId);
    const values = { title, content: $('note-content').value.trim(), tags: parseTags($('note-tags').value) };
    let note;
    if (existing) {
      Object.assign(existing, values, { updatedAt: new Date().toISOString() });
      note = existing;
    } else {
      note = { id: window.crypto?.randomUUID?.() || 'note-' + Date.now() + '-' + Math.random().toString(36).slice(2),
        ...values, ...nextPosition(), createdAt: new Date().toISOString() };
      state.notes.push(note);
    }
    state.formMode = null;
    state.editingId = null;
    state.selectedId = note.id;
    // A saved note should remain discoverable even if it no longer matches a filter.
    if (!matches(note)) resetFilters(false);
    render();
    persist(existing ? 'Note updated' : 'New idea added to your space');
    scheduleFit();
    $('edit-note').focus({ preventScroll: true });
  }

  function cancelEdit() {
    if (!canLeaveForm()) return;
    state.formMode = null;
    state.editingId = null;
    if (!state.selectedId) closeInspector();
    else { renderInspector(); $('edit-note').focus({ preventScroll: true }); }
  }

  function deleteNote() {
    const note = getNote(state.selectedId);
    if (!note || !window.confirm('Delete “' + note.title + '” and all its connections? This cannot be undone.')) return;
    state.notes = state.notes.filter((item) => item.id !== note.id);
    state.connections = state.connections.filter((edge) => edge.source !== note.id && edge.target !== note.id);
    if (state.tag && !state.notes.some((item) => item.tags.some((tag) => tag.toLowerCase() === state.tag.toLowerCase()))) state.tag = '';
    closeInspector();
    render();
    persist('Note deleted');
    scheduleFit();
  }

  function beginConnection() {
    const note = getNote(state.selectedId);
    if (!note) return;
    state.connectingFromId = note.id;
    renderConnectionMode();
    if (mobileQuery.matches) {
      $('inspector').hidden = true;
      $('app').classList.remove('inspector-open');
      updateDrawerAccessibility();
      $('cancel-connect').focus({ preventScroll: true });
    }
    toast('Choose another note to make a connection');
  }

  function cancelConnection(announce = true) {
    const active = Boolean(state.connectingFromId);
    state.connectingFromId = null;
    renderConnectionMode();
    if (active && state.selectedId) {
      openInspector();
      if (mobileQuery.matches) $('connect-note').focus({ preventScroll: true });
    }
    if (active && announce) toast('Connection cancelled');
  }

  function createConnection(targetId) {
    const sourceId = state.connectingFromId;
    if (!getNote(sourceId) || !getNote(targetId)) return;
    if (sourceId === targetId) { toast('Choose a different note to connect'); return; }
    if (state.connections.some((edge) => pairKey(edge.source, edge.target) === pairKey(sourceId, targetId))) {
      toast('These notes are already connected');
      return;
    }
    state.connections.push({ source: sourceId, target: targetId });
    closeSidebar(false);
    cancelConnection(false);
    render();
    persist('Ideas connected');
  }

  function unlinkNote(targetId) {
    const id = state.selectedId;
    state.connections = state.connections.filter((edge) => pairKey(edge.source, edge.target) !== pairKey(id, targetId));
    render();
    persist('Connection removed');
  }

  // Rendering creates all user-entered content with textContent.
  function render() {
    renderSidebar();
    renderCounts();
    renderGraph();
    renderList();
    renderFilters();
    renderInspector();
    renderConnectionMode();
    renderView();
    renderStorageStatus();
  }

  function renderCounts() {
    $('note-count').textContent = state.notes.length;
    $('connection-count').textContent = state.connections.length;
    $('sidebar-note-count').textContent = state.notes.length;
    if ($('workspace-note-label')) $('workspace-note-label').textContent = state.notes.length + (state.notes.length === 1 ? ' note' : ' notes');
    if ($('workspace-connection-label'))
      $('workspace-connection-label').textContent = state.connections.length +
        (state.connections.length === 1 ? ' connection' : ' connections');
  }

  function renderSidebar() {
    const fragment = document.createDocumentFragment();
    matchingNotes().forEach((note) => {
      const button = element('button', 'sidebar-note' + (state.selectedId === note.id ? ' is-selected' : ''));
      button.type = 'button';
      button.dataset.id = note.id;
      button.setAttribute('aria-pressed', String(state.selectedId === note.id));
      colorElement(button, note);
      button.append(element('span', 'note-dot'), element('span', 'sidebar-note-title', note.title));
      fragment.append(button);
    });
    if (!matchingNotes().length)
      fragment.append(element(
        'p',
        'sidebar-empty',
        state.notes.length ? 'No matching notes' : 'Your first idea starts here.'
      ));
    $('sidebar-notes').replaceChildren(fragment);
  }

  function renderFilters() {
    const counts = new Map();
    state.notes.forEach((note) => note.tags.forEach((tag) => {
      const key = tag.toLowerCase();
      const item = counts.get(key);
      counts.set(key, { label: item?.label || tag, count: (item?.count || 0) + 1 });
    }));
    const fragment = document.createDocumentFragment();
    [...counts.entries()].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0])).forEach(([key, item]) => {
      const button = element('button', 'filter-tag' + (state.tag.toLowerCase() === key ? ' is-active' : ''));
      button.type = 'button'; button.dataset.tag = key;
      button.setAttribute('aria-pressed', String(state.tag.toLowerCase() === key));
      button.append(element('span', '', item.label), element('span', 'filter-tag-count', item.count));
      fragment.append(button);
    });
    if (!counts.size) fragment.append(element('p', 'sidebar-empty', 'Add tags to organize your ideas.'));
    $('tag-filters').replaceChildren(fragment);
    $('clear-filters').hidden = !hasFilters();
    $('clear-search').hidden = !state.query;
    $('filter-summary').hidden = !hasFilters();
    if (hasFilters())
      $('filter-summary-text').textContent = matchingNotes().length + ' of ' +
        state.notes.length + ' notes' +
        (state.tag ? ' tagged #' + state.tag : ' match your search');
    $('reset-filters').hidden = !hasFilters();
  }

  function renderGraph() {
    const fragment = document.createDocumentFragment();
    state.notes.forEach((note) => {
      const selected = state.selectedId === note.id;
      const match = matches(note);
      const card = element('button', 'graph-node' + (selected ? ' is-selected' : '') +
        (hasFilters() ? (match ? ' is-match' : ' is-dimmed') : ''));
      card.type = 'button'; card.dataset.id = note.id;
      card.style.left = note.x + 'px'; card.style.top = note.y + 'px';
      card.setAttribute('aria-pressed', String(selected));
      card.setAttribute('aria-label', note.title + ', ' + connectedIds(note.id).length + ' connections. Open note details.');
      colorElement(card, note);
      const top = element('span', 'node-top');
      const symbol = element('span', 'node-icon'); symbol.append(icon(note.id === 'fundamentals' ? 'code' : 'note'));
      top.append(symbol, element('span', 'node-type', notePalette(note).label));
      const bottom = element('span', 'node-bottom');
      bottom.append(element('span', 'tag', note.tags[0] ? '# ' + note.tags[0] : 'untagged'));
      const connectionCount = element('span', 'node-connections');
      connectionCount.append(icon('link'), document.createTextNode(connectedIds(note.id).length));
      bottom.append(connectionCount);
      card.append(top, element('span', 'node-title', note.title),
        element('span', 'node-preview', note.content || 'A new idea, ready to grow.'), bottom);
      fragment.append(card);
    });
    $('graph-nodes').replaceChildren(fragment);
    updateWorldSize();
    renderLines();
    const empty = !matchingNotes().length;
    $('graph-empty').hidden = !empty;
    $('graph-empty-title').textContent = state.notes.length ? 'No ideas found' : 'Make room for your first idea';
    $('graph-empty-text').textContent = state.notes.length
      ? 'Try a different search or clear your filters to see your notes.'
      : 'Capture a thought, add a tag, and start connecting what you learn.';
    $('graph-empty-action').textContent = state.notes.length ? 'Clear search & filters' : 'Create your first note';
  }

  function updateWorldSize() {
    state.worldWidth = Math.max(BASE_WIDTH, ...state.notes.map((note) => note.x + NODE_WIDTH + 48));
    state.worldHeight = Math.max(BASE_HEIGHT, ...state.notes.map((note) => note.y + NODE_HEIGHT + 42));
    $('graph-world').style.width = state.worldWidth + 'px';
    $('graph-world').style.height = state.worldHeight + 'px';
    $('connection-lines').setAttribute('viewBox', '0 0 ' + state.worldWidth + ' ' + state.worldHeight);
    $('connection-lines').setAttribute('width', state.worldWidth);
    $('connection-lines').setAttribute('height', state.worldHeight);
    applyZoom();
  }

  function renderLines() {
    const fragment = document.createDocumentFragment();
    const cards = new Map([...$('graph-nodes').children].map((card) => [card.dataset.id, card]));
    state.connections.forEach((edge) => {
      const a = getNote(edge.source); const b = getNote(edge.target);
      if (!a || !b) return;
      const aw = cards.get(a.id)?.offsetWidth || NODE_WIDTH;
      const ah = cards.get(a.id)?.offsetHeight || NODE_HEIGHT;
      const bw = cards.get(b.id)?.offsetWidth || NODE_WIDTH;
      const bh = cards.get(b.id)?.offsetHeight || NODE_HEIGHT;
      const ac = { x: a.x + aw / 2, y: a.y + ah / 2 };
      const bc = { x: b.x + bw / 2, y: b.y + bh / 2 };
      const dx = bc.x - ac.x; const dy = bc.y - ac.y;
      const horizontal = Math.abs(dx) / ((aw + bw) / 2) >= Math.abs(dy) / ((ah + bh) / 2);
      const direction = horizontal ? (dx >= 0 ? 1 : -1) : (dy >= 0 ? 1 : -1);
      const start = horizontal ? { x: ac.x + direction * aw / 2, y: ac.y } : { x: ac.x, y: ac.y + direction * ah / 2 };
      const end = horizontal ? { x: bc.x - direction * bw / 2, y: bc.y } : { x: bc.x, y: bc.y - direction * bh / 2 };
      const bend = Math.max(34, (horizontal ? Math.abs(end.x - start.x) : Math.abs(end.y - start.y)) * 0.5);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', horizontal
        ? `M ${start.x} ${start.y} C ${start.x + direction * bend} ${start.y}, ${end.x - direction * bend} ${end.y}, ${end.x} ${end.y}`
        : `M ${start.x} ${start.y} C ${start.x} ${start.y + direction * bend}, ${end.x} ${end.y - direction * bend}, ${end.x} ${end.y}`);
      const active = state.selectedId === a.id || state.selectedId === b.id;
      path.setAttribute(
        'class',
        'connection-line' + (active ? ' is-highlighted' : '') +
        (hasFilters() && (!matches(a) || !matches(b)) ? ' is-dimmed' : '')
      );
      fragment.append(path);
    });
    $('connection-lines').replaceChildren(fragment);
  }

  function renderList() {
    const fragment = document.createDocumentFragment();
    matchingNotes().forEach((note) => {
      const card = element('article', 'note-list-card' + (note.id === state.selectedId ? ' is-selected' : ''));
      colorElement(card, note);
      const button = element('button', 'list-note-main'); button.type = 'button'; button.dataset.id = note.id;
      const symbol = element('span', 'list-note-icon'); symbol.append(icon('note'));
      const copy = element('span', 'list-note-copy');
      const tags = element('span', 'list-note-tags');
      note.tags.forEach((tag) => tags.append(element('span', 'tag', '# ' + tag)));
      copy.append(
        element('span', 'list-note-title', note.title),
        element('span', 'list-note-preview', note.content || 'A new idea, ready to grow.'),
        tags
      );
      const count = connectedIds(note.id).length;
      const meta = element('span', 'list-note-meta', count + (count === 1 ? ' connection' : ' connections'));
      button.append(symbol, copy, meta, icon('arrow'));
      card.append(button); fragment.append(card);
    });
    $('list-notes').replaceChildren(fragment);
    $('list-empty').hidden = Boolean(matchingNotes().length);
    $('list-empty-title').textContent = state.notes.length ? 'No ideas found' : 'Your knowledge space starts here';
    $('list-empty-text').textContent = state.notes.length
      ? 'Try another search or clear your filters.'
      : 'Create your first note and give your ideas a place to grow.';
    $('list-empty-action').textContent = state.notes.length ? 'Clear search & filters' : 'Create your first note';
  }

  function renderInspector() {
    const editing = Boolean(state.formMode);
    $('detail-view').hidden = editing;
    $('note-form').hidden = !editing;
    $('inspector-title').textContent = editing ? (state.formMode === 'create' ? 'New note' : 'Edit note') : 'Note details';
    $('form-heading').textContent = state.formMode === 'edit' ? 'Refine your idea' : 'Capture an idea';
    if (editing) return;
    const note = getNote(state.selectedId);
    if (!note) return;
    colorElement($('detail-view'), note);
    $('detail-category').textContent = notePalette(note).label;
    $('detail-note-title').textContent = note.title;
    $('detail-content').textContent = note.content || 'No content yet. Edit this note to add your thoughts.';
    const tags = document.createDocumentFragment();
    note.tags.forEach((tag) => tags.append(element('span', 'tag', '# ' + tag)));
    if (!note.tags.length) tags.append(element('span', 'no-tags', 'No tags yet'));
    $('detail-tags').replaceChildren(tags);
    const ids = connectedIds(note.id);
    $('connected-count').textContent = ids.length;
    const connections = document.createDocumentFragment();
    ids.forEach((id) => {
      const connected = getNote(id);
      if (!connected) return;
      const row = element('div', 'connected-note'); colorElement(row, connected);
      const open = element('button', 'connected-open'); open.type = 'button'; open.dataset.id = id;
      open.append(element('span', 'note-dot'), element('span', '', connected.title));
      const unlink = element('button', 'unlink-note'); unlink.type = 'button'; unlink.dataset.id = id;
      unlink.setAttribute('aria-label', 'Unlink ' + connected.title); unlink.title = 'Remove connection'; unlink.append(icon('unlink'));
      row.append(open, unlink); connections.append(row);
    });
    if (!ids.length)
      connections.append(element(
        'p',
        'connections-empty',
        'Every idea starts somewhere. Connect this note to another to see the bigger picture.'
      ));
    $('connected-notes').replaceChildren(connections);
    const date = new Date(note.createdAt);
    $('detail-created').textContent = Number.isNaN(date.getTime())
      ? 'Saved in your knowledge space'
      : 'Created ' + date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
  }

  function renderConnectionMode() {
    const source = getNote(state.connectingFromId);
    $('connection-banner').hidden = !source;
    $('app').classList.toggle('is-connecting', Boolean(source));
    $('graph-nodes').classList.toggle('is-connecting', Boolean(source));
    if (source) $('connection-message').textContent = 'Connect “' + source.title + '” with another note';
    $('connect-note').classList.toggle('is-active', Boolean(source));
    $('connect-note').setAttribute('aria-pressed', String(Boolean(source)));
  }

  function renderView() {
    const graph = state.view === 'graph';
    $('graph-view').hidden = !graph;
    $('list-view').hidden = graph;
    $('graph-view-btn').classList.toggle('is-active', graph);
    $('list-view-btn').classList.toggle('is-active', !graph);
    $('graph-view-btn').setAttribute('aria-pressed', String(graph));
    $('list-view-btn').setAttribute('aria-pressed', String(!graph));
  }

  function resetFilters(rerender = true) {
    state.query = ''; state.tag = ''; $('search-input').value = '';
    if (rerender) { render(); $('search-input').focus({ preventScroll: true }); }
  }

  // Canvas coordinates remain in world units. Pointer movement is divided by
  // zoom, and the same transform wraps both SVG lines and note cards.
  function applyZoom() {
    const viewport = $('graph-viewport');
    const insetX = Math.max(16, (viewport.clientWidth - state.worldWidth * state.zoom) / 2);
    $('graph-world').style.transform = 'scale(' + state.zoom + ')';
    $('graph-world').style.left = insetX + 'px';
    $('graph-world').style.top = GRAPH_TOP_INSET + 'px';
    $('graph-sizer').style.width = state.worldWidth * state.zoom + insetX * 2 + 'px';
    $('graph-sizer').style.height = state.worldHeight * state.zoom + GRAPH_TOP_INSET + GRAPH_BOTTOM_INSET + 'px';
    $('zoom-level').textContent = Math.round(state.zoom * 100) + '%';
    $('zoom-out').disabled = state.zoom <= 0.45;
    $('zoom-in').disabled = state.zoom >= 1.5;
  }

  function zoomTo(value) {
    const viewport = $('graph-viewport');
    const previousLeft = parseFloat($('graph-world').style.left) || 0;
    const centerX = (viewport.scrollLeft + viewport.clientWidth / 2 - previousLeft) / state.zoom;
    const centerY = (viewport.scrollTop + viewport.clientHeight / 2 - GRAPH_TOP_INSET) / state.zoom;
    state.autoFit = false;
    state.zoom = Math.max(0.45, Math.min(1.5, Number(value.toFixed(3))));
    applyZoom();
    viewport.scrollLeft = centerX * state.zoom + (parseFloat($('graph-world').style.left) || 0) - viewport.clientWidth / 2;
    viewport.scrollTop = centerY * state.zoom + GRAPH_TOP_INSET - viewport.clientHeight / 2;
  }

  function resetView() {
    if (state.view !== 'graph') return;
    const viewport = $('graph-viewport');
    if (!viewport.clientWidth || !viewport.clientHeight) return;
    state.autoFit = true;
    state.zoom = Math.max(0.65, Math.min(1, (viewport.clientWidth - 32) / state.worldWidth,
      (viewport.clientHeight - GRAPH_TOP_INSET - GRAPH_BOTTOM_INSET) / state.worldHeight));
    applyZoom();
    viewport.scrollLeft = Math.max(0, (state.worldWidth * state.zoom - viewport.clientWidth) / 2);
    viewport.scrollTop = 0;
  }

  let fitFrame = null;
  function scheduleFit() {
    if (!state.autoFit) return;
    cancelAnimationFrame(fitFrame);
    fitFrame = requestAnimationFrame(() => {
      if (state.autoFit) resetView();
    });
  }

  function startDrag(event) {
    const card = event.target.closest('.graph-node');
    if (!card || event.button !== 0 || state.drag) return;
    const note = getNote(card.dataset.id);
    if (!note) return;
    event.preventDefault();
    card.focus({ preventScroll: true });
    card.setPointerCapture(event.pointerId);
    state.drag = { card, note, pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY,
      startX: note.x, startY: note.y, scrollLeft: $('graph-viewport').scrollLeft,
      scrollTop: $('graph-viewport').scrollTop, moved: false };
  }

  function moveDrag(event) {
    const drag = state.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const viewport = $('graph-viewport');
    const dx = event.clientX - drag.clientX;
    const dy = event.clientY - drag.clientY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (state.connectingFromId) return;
    state.autoFit = false;
    drag.moved = true;
    drag.card.classList.add('is-dragging');
    drag.note.x = Math.max(20, Math.min(8000, drag.startX + (dx + viewport.scrollLeft - drag.scrollLeft) / state.zoom));
    drag.note.y = Math.max(20, Math.min(8000, drag.startY + (dy + viewport.scrollTop - drag.scrollTop) / state.zoom));
    drag.card.style.left = drag.note.x + 'px'; drag.card.style.top = drag.note.y + 'px';
    renderLines();
  }

  function endDrag(event, cancelled = false) {
    const drag = state.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    state.drag = null;
    if (drag.card.hasPointerCapture(event.pointerId)) drag.card.releasePointerCapture(event.pointerId);
    drag.card.classList.remove('is-dragging');
    if (cancelled) {
      drag.note.x = drag.startX; drag.note.y = drag.startY;
      drag.card.style.left = drag.startX + 'px'; drag.card.style.top = drag.startY + 'px';
      renderLines(); return;
    }
    if (drag.moved) {
      updateWorldSize();
      persist();
    } else selectNote(drag.note.id);
  }

  function openSidebar() {
    state.sidebarOpen = true;
    $('app').classList.add('sidebar-open');
    $('sidebar-backdrop').hidden = false;
    $('sidebar-toggle').setAttribute('aria-expanded', 'true');
    updateDrawerAccessibility();
    $('sidebar-close').focus({ preventScroll: true });
  }

  function closeSidebar(restoreFocus = true) {
    const wasOpen = state.sidebarOpen;
    state.sidebarOpen = false;
    $('app').classList.remove('sidebar-open');
    $('sidebar-backdrop').hidden = true;
    $('sidebar-toggle').setAttribute('aria-expanded', 'false');
    updateDrawerAccessibility();
    if (wasOpen && restoreFocus) $('sidebar-toggle').focus({ preventScroll: true });
  }

  function updateDrawerAccessibility() {
    if (sidebarQuery.matches && state.sidebarOpen) {
      $('sidebar').setAttribute('role', 'dialog'); $('sidebar').setAttribute('aria-modal', 'true');
    } else {
      $('sidebar').removeAttribute('role'); $('sidebar').removeAttribute('aria-modal');
    }
    if (mobileQuery.matches && !$('inspector').hidden) {
      $('inspector').setAttribute('role', 'dialog'); $('inspector').setAttribute('aria-modal', 'true');
    } else {
      $('inspector').removeAttribute('role'); $('inspector').removeAttribute('aria-modal');
    }
    // A translated-offscreen sidebar must not remain in the keyboard tab order.
    $('sidebar').inert = sidebarQuery.matches && !state.sidebarOpen;
  }

  function trapDrawerFocus(event) {
    if (event.key !== 'Tab') return;
    const drawer = state.sidebarOpen && sidebarQuery.matches ? $('sidebar') :
      mobileQuery.matches && !$('inspector').hidden ? $('inspector') : null;
    if (!drawer) return;
    const targets = [...drawer.querySelectorAll('button:not([disabled]), input, textarea, [tabindex="0"], a[href]')]
      .filter((target) => !target.closest('[hidden]') && target.getClientRects().length);
    if (!targets.length) return;
    const first = targets[0]; const last = targets[targets.length - 1];
    if (event.shiftKey && (document.activeElement === first || !drawer.contains(document.activeElement))) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !drawer.contains(document.activeElement))) {
      event.preventDefault(); first.focus();
    }
  }

  function bindEvents() {
    $('theme-toggle').addEventListener('click', toggleTheme);
    systemThemeQuery.addEventListener('change', () => {
      if (!themePreference) applyTheme(systemThemeQuery.matches ? 'dark' : 'light');
    });
    $('new-note').addEventListener('click', () => beginNoteForm());
    $('sidebar-new-note').addEventListener('click', () => beginNoteForm());
    $('edit-note').addEventListener('click', () => beginNoteForm(state.selectedId));
    $('note-form').addEventListener('submit', saveNote);
    $('note-form').noValidate = true;
    $('note-title').addEventListener('input', () => {
      if ($('note-title').value.trim()) { $('title-error').hidden = true; $('note-title').removeAttribute('aria-invalid'); }
    });
    $('cancel-edit').addEventListener('click', cancelEdit);
    $('inspector-close').addEventListener('click', closeInspector);
    $('delete-note').addEventListener('click', deleteNote);
    $('connect-note').addEventListener('click', () => state.connectingFromId ? cancelConnection() : beginConnection());
    $('cancel-connect').addEventListener('click', () => cancelConnection());
    $('sidebar-notes').addEventListener('click', (event) => {
      const button = event.target.closest('[data-id]'); if (button) selectNote(button.dataset.id);
    });
    $('list-notes').addEventListener('click', (event) => {
      const button = event.target.closest('[data-id]'); if (button) selectNote(button.dataset.id);
    });
    $('connected-notes').addEventListener('click', (event) => {
      const unlink = event.target.closest('.unlink-note');
      if (unlink) { unlinkNote(unlink.dataset.id); return; }
      const open = event.target.closest('.connected-open'); if (open) selectNote(open.dataset.id);
    });
    $('search-input').addEventListener('input', (event) => {
      state.query = event.target.value;
      renderSidebar(); renderFilters(); renderGraph(); renderList(); renderConnectionMode();
    });
    $('clear-search').addEventListener('click', () => {
      state.query = ''; $('search-input').value = ''; render(); $('search-input').focus();
    });
    $('tag-filters').addEventListener('click', (event) => {
      const button = event.target.closest('[data-tag]');
      if (button) {
        const key = button.dataset.tag;
        state.tag = state.tag === key ? '' : key; render();
        [...$('tag-filters').children].find((item) => item.dataset.tag === key)?.focus({ preventScroll: true });
      }
    });
    $('clear-filters').addEventListener('click', () => resetFilters());
    $('reset-filters').addEventListener('click', () => resetFilters());
    [$('graph-empty-action'), $('list-empty-action')].forEach((button) => button.addEventListener('click', () => {
      if (state.notes.length) resetFilters(); else beginNoteForm();
    }));
    $('graph-view-btn').addEventListener('click', () => {
      state.view = 'graph'; renderView(); renderGraph(); renderConnectionMode(); scheduleFit();
    });
    $('list-view-btn').addEventListener('click', () => { state.view = 'list'; renderView(); });
    $('zoom-in').addEventListener('click', () => zoomTo(state.zoom + 0.1));
    $('zoom-out').addEventListener('click', () => zoomTo(state.zoom - 0.1));
    $('reset-view').addEventListener('click', resetView);
    $('graph-nodes').addEventListener('pointerdown', startDrag);
    document.addEventListener('pointermove', moveDrag);
    document.addEventListener('pointerup', (event) => endDrag(event));
    document.addEventListener('pointercancel', (event) => endDrag(event, true));
    $('graph-nodes').addEventListener('click', (event) => {
      // Pointer clicks are handled after the drag threshold; detail===0 is keyboard/AT.
      const card = event.target.closest('.graph-node');
      if (card && event.detail === 0) selectNote(card.dataset.id);
    });
    $('sidebar-toggle').addEventListener('click', () => state.sidebarOpen ? closeSidebar() : openSidebar());
    $('sidebar-close').addEventListener('click', () => closeSidebar());
    $('sidebar-backdrop').addEventListener('click', () => closeSidebar());
    document.addEventListener('keydown', (event) => {
      const typing = event.target.closest('input, textarea, [contenteditable="true"]');
      if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey &&
          !state.sidebarOpen && !(mobileQuery.matches && !$('inspector').hidden)) {
        event.preventDefault(); $('search-input').focus();
      }
      if (event.key === 'Escape') {
        if (state.connectingFromId) cancelConnection();
        else if (state.sidebarOpen) closeSidebar();
        else if (!$('inspector').hidden) closeInspector();
      }
      trapDrawerFocus(event);
    });
    window.addEventListener('beforeunload', (event) => {
      if ((state.formMode && formSnapshot() !== state.formOriginal) || !state.saved) {
        event.preventDefault(); event.returnValue = '';
      }
    });
    const onBreakpoint = () => {
      if (!sidebarQuery.matches) closeSidebar(false);
      updateDrawerAccessibility(); scheduleFit();
    };
    sidebarQuery.addEventListener('change', onBreakpoint);
    mobileQuery.addEventListener('change', onBreakpoint);
    if (window.ResizeObserver) new ResizeObserver(scheduleFit).observe($('graph-viewport'));
    else window.addEventListener('resize', scheduleFit);
  }

  function initialize() {
    syncThemeButton();
    const loaded = storage.load();
    if (loaded.kind === 'missing') {
      Object.assign(state, demonstrationWorkspace());
      state.saved = storage.save(state);
    } else if (loaded.kind === 'saved') Object.assign(state, loaded.data);
    else state.saved = false;
    if (!mobileQuery.matches && state.notes.length) {
      state.selectedId = getNote('fundamentals')?.id || state.notes[0].id;
      openInspector();
    } else $('inspector').hidden = true;
    bindEvents();
    render(); updateDrawerAccessibility(); scheduleFit();
    if (loaded.kind === 'error') toast('Your saved space could not be read. New changes will stay in this tab until they can be saved.', true);
    else if (!state.saved) toast('Browser storage is unavailable. You can still explore and edit in this tab.', true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else initialize();
})();
