'use strict';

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
  if (sourceId === targetId) {
    toast('Choose a different note to connect');
    return;
  }
  const newPair = pairKey(sourceId, targetId);
  const alreadyConnected = state.connections.some((connection) => {
    return pairKey(connection.source, connection.target) === newPair;
  });
  if (alreadyConnected) {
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

