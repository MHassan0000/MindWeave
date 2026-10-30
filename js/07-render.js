'use strict';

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

