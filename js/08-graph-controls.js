'use strict';

function resetFilters(rerender = true) {
  state.query = '';
  state.tag = '';
  $('search-input').value = '';
  if (rerender) {
    render();
    $('search-input').focus({ preventScroll: true });
  }
}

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
  const availableWidth = viewport.clientWidth - 32;
  const availableHeight = viewport.clientHeight - GRAPH_TOP_INSET - GRAPH_BOTTOM_INSET;
  const widthScale = availableWidth / state.worldWidth;
  const heightScale = availableHeight / state.worldHeight;
  state.zoom = Math.max(0.65, Math.min(1, widthScale, heightScale));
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
  const scrollX = viewport.scrollLeft - drag.scrollLeft;
  const scrollY = viewport.scrollTop - drag.scrollTop;
  const nextX = drag.startX + (dx + scrollX) / state.zoom;
  const nextY = drag.startY + (dy + scrollY) / state.zoom;
  drag.note.x = Math.max(20, Math.min(8000, nextX));
  drag.note.y = Math.max(20, Math.min(8000, nextY));
  drag.card.style.left = drag.note.x + 'px';
  drag.card.style.top = drag.note.y + 'px';
  renderLines();
}

function endDrag(event, cancelled = false) {
  const drag = state.drag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  state.drag = null;
  if (drag.card.hasPointerCapture(event.pointerId)) drag.card.releasePointerCapture(event.pointerId);
  drag.card.classList.remove('is-dragging');
  if (cancelled) {
    drag.note.x = drag.startX;
  drag.note.y = drag.startY;
    drag.card.style.left = drag.startX + 'px';
  drag.card.style.top = drag.startY + 'px';
    renderLines();
  return;
  }
  if (drag.moved) {
    updateWorldSize();
    persist();
  } else selectNote(drag.note.id);
}

