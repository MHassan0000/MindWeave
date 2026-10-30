'use strict';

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
    $('sidebar').setAttribute('role', 'dialog');
  $('sidebar').setAttribute('aria-modal', 'true');
  } else {
    $('sidebar').removeAttribute('role');
  $('sidebar').removeAttribute('aria-modal');
  }
  if (mobileQuery.matches && !$('inspector').hidden) {
    $('inspector').setAttribute('role', 'dialog');
  $('inspector').setAttribute('aria-modal', 'true');
  } else {
    $('inspector').removeAttribute('role');
  $('inspector').removeAttribute('aria-modal');
  }
  $('sidebar').inert = sidebarQuery.matches && !state.sidebarOpen;
}

function trapDrawerFocus(event) {
  if (event.key !== 'Tab') return;
  let drawer = null;
  if (state.sidebarOpen && sidebarQuery.matches) {
    drawer = $('sidebar');
  } else if (mobileQuery.matches && !$('inspector').hidden) {
    drawer = $('inspector');
  }
  if (!drawer) return;
  const targets = [...drawer.querySelectorAll('button:not([disabled]), input, textarea, [tabindex="0"], a[href]')]
    .filter((target) => !target.closest('[hidden]') && target.getClientRects().length);
  if (!targets.length) return;
  const first = targets[0];
  const last = targets[targets.length - 1];
  if (event.shiftKey && (document.activeElement === first || !drawer.contains(document.activeElement))) {
    event.preventDefault(); last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !drawer.contains(document.activeElement))) {
    event.preventDefault(); first.focus();
  }
}

