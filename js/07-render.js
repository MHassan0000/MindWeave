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
  const notes = matchingNotes();
  let html = '';

  for (const note of notes) {
    const selected = state.selectedId === note.id;
    html += `
      <button type="button" class="sidebar-note ${selected ? 'is-selected' : ''}"
              data-id="${escapeHTML(note.id)}" aria-pressed="${selected}">
        <span class="note-dot"></span>
        <span class="sidebar-note-title">${escapeHTML(note.title)}</span>
      </button>`;
  }

  if (notes.length === 0) {
    const message = state.notes.length ? 'No matching notes' : 'Your first idea starts here.';
    html = `<p class="sidebar-empty">${message}</p>`;
  }

  $('sidebar-notes').innerHTML = html;
  colorNotes('sidebar-notes');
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
  let html = '';

  for (const note of state.notes) {
    const selected = state.selectedId === note.id;
    const dimmed = hasFilters() && !matches(note);
    const count = connectedIds(note.id).length;
    const tag = note.tags[0] ? '# ' + note.tags[0] : 'untagged';
    const symbol = note.id === 'fundamentals' ? 'code' : 'note';

    html += `
      <button type="button" class="graph-node ${selected ? 'is-selected' : ''} ${dimmed ? 'is-dimmed' : ''}"
              data-id="${escapeHTML(note.id)}" aria-pressed="${selected}"
              aria-label="${escapeHTML(note.title)}, ${count} connections. Open note details."
              style="left: ${Number(note.x)}px; top: ${Number(note.y)}px;">
        <span class="node-top">
          <span class="node-icon">${icon(symbol).outerHTML}</span>
          <span class="node-type">${escapeHTML(notePalette(note).label)}</span>
        </span>
        <span class="node-title">${escapeHTML(note.title)}</span>
        <span class="node-preview">${escapeHTML(note.content || 'A new idea, ready to grow.')}</span>
        <span class="node-bottom">
          <span class="tag">${escapeHTML(tag)}</span>
          <span class="node-connections">${icon('link').outerHTML} ${count}</span>
        </span>
      </button>`;
  }

  $('graph-nodes').innerHTML = html;
  colorNotes('graph-nodes');
  updateWorldSize();
  renderLines();
  renderEmptyView('graph', 'Make room for your first idea',
    'Capture a thought, add a tag, and start connecting what you learn.');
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
    const a = getNote(edge.source);
  const b = getNote(edge.target);
    if (!a || !b) return;
    const startCard = cards.get(a.id);
    const endCard = cards.get(b.id);
    const startX = a.x + (startCard?.offsetWidth || NODE_WIDTH) / 2;
    const startY = a.y + (startCard?.offsetHeight || NODE_HEIGHT) / 2;
    const endX = b.x + (endCard?.offsetWidth || NODE_WIDTH) / 2;
    const endY = b.y + (endCard?.offsetHeight || NODE_HEIGHT) / 2;
    const middleX = (startX + endX) / 2;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M ${startX} ${startY} C ${middleX} ${startY}, ${middleX} ${endY}, ${endX} ${endY}`);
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
  let html = '';

  for (const note of matchingNotes()) {
    const selected = note.id === state.selectedId;
    const count = connectedIds(note.id).length;

    html += `
      <article class="note-list-card ${selected ? 'is-selected' : ''}" data-id="${escapeHTML(note.id)}">
        <button type="button" class="list-note-main" data-id="${escapeHTML(note.id)}">
          <span class="list-note-icon">${icon('note').outerHTML}</span>
          <span class="list-note-copy">
            <span class="list-note-title">${escapeHTML(note.title)}</span>
            <span class="list-note-preview">${escapeHTML(note.content || 'A new idea, ready to grow.')}</span>
            <span class="list-note-tags">${renderTags(note.tags)}</span>
          </span>
          <span class="list-note-meta">${count} ${count === 1 ? 'connection' : 'connections'}</span>
          ${icon('arrow').outerHTML}
        </button>
      </article>`;
  }

  $('list-notes').innerHTML = html;
  colorNotes('list-notes');
  renderEmptyView('list', 'Your knowledge space starts here',
    'Create your first note and give your ideas a place to grow.');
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
  $('detail-tags').innerHTML = note.tags.length
    ? renderTags(note.tags)
    : '<span class="no-tags">No tags yet</span>';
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


function renderEmptyView(view, title, message) {
  const hasNotes = state.notes.length > 0;
  $(view + '-empty').hidden = matchingNotes().length > 0;
  $(view + '-empty-title').textContent = hasNotes ? 'No ideas found' : title;
  $(view + '-empty-text').textContent = hasNotes
    ? 'Try another search or clear your filters.' : message;
  $(view + '-empty-action').textContent = hasNotes
    ? 'Clear search & filters' : 'Create your first note';
}
