'use strict';

function on(id, event, handler) {
  $(id).addEventListener(event, handler);
}

function bindEvents() {
  on('theme-toggle', 'click', toggleTheme);
  systemThemeQuery.addEventListener('change', () => {
    if (!themePreference) applyTheme(systemThemeQuery.matches ? 'dark' : 'light');
  });
  on('new-note', 'click', () => beginNoteForm());
  on('sidebar-new-note', 'click', () => beginNoteForm());
  on('edit-note', 'click', () => beginNoteForm(state.selectedId));
  on('note-form', 'submit', saveNote);
  $('note-form').noValidate = true;
  on('note-title', 'input', () => {
    if ($('note-title').value.trim()) { $('title-error').hidden = true;
  $('note-title').removeAttribute('aria-invalid'); }
  });
  on('cancel-edit', 'click', cancelEdit);
  on('inspector-close', 'click', closeInspector);
  on('delete-note', 'click', deleteNote);
  on('connect-note', 'click', () => state.connectingFromId ? cancelConnection() : beginConnection());
  on('cancel-connect', 'click', () => cancelConnection());
  ['sidebar-notes', 'list-notes'].forEach((id) => {
    on(id, 'click', (event) => {
      const button = event.target.closest('[data-id]');
      if (button) selectNote(button.dataset.id);
    });
  });
  on('connected-notes', 'click', (event) => {
    const unlink = event.target.closest('.unlink-note');
    if (unlink) { unlinkNote(unlink.dataset.id);
  return; }
    const open = event.target.closest('.connected-open'); if (open) selectNote(open.dataset.id);
  });
  on('search-input', 'input', (event) => {
    state.query = event.target.value;
    renderSidebar(); renderFilters(); renderGraph(); renderList(); renderConnectionMode();
  });
  on('clear-search', 'click', () => {
    state.query = '';
  $('search-input').value = '';
  render();
  $('search-input').focus();
  });
  on('tag-filters', 'click', (event) => {
    const button = event.target.closest('[data-tag]');
    if (button) {
      const key = button.dataset.tag;
      state.tag = state.tag === key ? '' : key;
  render();
      [...$('tag-filters').children].find((item) => item.dataset.tag === key)?.focus({ preventScroll: true });
    }
  });
  on('clear-filters', 'click', () => resetFilters());
  on('reset-filters', 'click', () => resetFilters());
  [$('graph-empty-action'), $('list-empty-action')].forEach((button) => button.addEventListener('click', () => {
    if (state.notes.length) resetFilters(); else beginNoteForm();
  }));
  on('graph-view-btn', 'click', () => {
    state.view = 'graph'; renderView(); renderGraph(); renderConnectionMode(); scheduleFit();
  });
  on('list-view-btn', 'click', () => { state.view = 'list'; renderView(); });
  on('zoom-in', 'click', () => zoomTo(state.zoom + 0.1));
  on('zoom-out', 'click', () => zoomTo(state.zoom - 0.1));
  on('reset-view', 'click', resetView);
  on('graph-nodes', 'pointerdown', startDrag);
  document.addEventListener('pointermove', moveDrag);
  document.addEventListener('pointerup', (event) => endDrag(event));
  document.addEventListener('pointercancel', (event) => endDrag(event, true));
  on('graph-nodes', 'click', (event) => {
    const card = event.target.closest('.graph-node');
    if (card && event.detail === 0) selectNote(card.dataset.id);
  });
  on('sidebar-toggle', 'click', () => state.sidebarOpen ? closeSidebar() : openSidebar());
  on('sidebar-close', 'click', () => closeSidebar());
  on('sidebar-backdrop', 'click', () => closeSidebar());
  document.addEventListener('keydown', (event) => {
    const typing = event.target.closest('input, textarea, [contenteditable="true"]');
    if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey &&
        !state.sidebarOpen && !(mobileQuery.matches && !$('inspector').hidden)) {
      event.preventDefault();
  $('search-input').focus();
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

