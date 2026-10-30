'use strict';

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
  if (state.connectingFromId) { createConnection(id);
  return; }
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
  const content = $('note-content').value.trim();
  const tags = parseTags($('note-tags').value);
  const values = { title, content, tags };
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
  else { renderInspector();
  $('edit-note').focus({ preventScroll: true }); }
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

