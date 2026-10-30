'use strict';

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

