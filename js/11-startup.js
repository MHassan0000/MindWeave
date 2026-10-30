'use strict';

function initialize() {
  syncThemeButton();
  const loaded = storage.load();
  if (loaded.kind === 'missing') {
    Object.assign(state, demonstrationWorkspace());
    state.saved = storage.save(state);
  } else if (loaded.kind === 'saved') {
    state.notes = loaded.data.notes;
    state.connections = loaded.data.connections;
  } else {
    state.saved = false;
  }
  if (!mobileQuery.matches && state.notes.length) {
    state.selectedId = getNote('fundamentals')?.id || state.notes[0].id;
    openInspector();
  } else $('inspector').hidden = true;
  bindEvents();
  render();
  updateDrawerAccessibility();
  scheduleFit();
  if (loaded.kind === 'error') toast('Your saved space could not be read. New changes will stay in this tab until they can be saved.', true);
  else if (!state.saved) toast('Browser storage is unavailable. You can still explore and edit in this tab.', true);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize, { once: true });
} else initialize();
