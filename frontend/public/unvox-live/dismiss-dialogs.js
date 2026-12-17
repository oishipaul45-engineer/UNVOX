/* UNVOX dismissal v1: no replacement panels or business logic. */
(() => {
  'use strict';
  if (window.__unvoxDismissInstalled) return;
  window.__unvoxDismissInstalled = true;
  const $ = (id) => document.getElementById(id);
  const visible = el => !!(el && el.isConnected && !el.closest('[hidden],[inert],[aria-hidden="true"]') && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  function workspaceClose() {
    const button = $('uv2-close');
    if (button && !button.disabled) { button.click(); return true; }
    if (typeof window.UNVOXPhase2?.close === 'function') { window.UNVOXPhase2.close(); return true; }
    return false;
  }
  function senseClose() {
    const button = $('uv-hf-trigger');
    if (button && !button.disabled && visible($('uv-hf-panel'))) { button.click(); return true; }
    return false;
  }
  function customDialog() {
    const list = [...document.querySelectorAll('dialog[open],[role="dialog"][aria-modal="true"]')];
    return list.reverse().find(el => visible(el) && !el.closest('#unvox-sos-overlay,#uv-dashboard-panel,#uv-hf-panel,#uv2-workspace'));
  }
  function customClose(el) {
    const control = [...el.querySelectorAll('button')].find(b => visible(b) && !b.disabled && /^(close(?:\s+.*)?|dismiss(?:\s+.*)?|×|✕|✖)$/i.test((b.getAttribute('aria-label') || b.textContent).trim()));
    if (control) { control.click(); return true; }
    if (el instanceof HTMLDialogElement && el.open) {
      if (typeof el.requestClose === 'function') el.requestClose();
      else if (el.dispatchEvent(new Event('cancel',{cancelable:true}))) el.close();
      return true;
    }
    return false;
  }
  function blocked() {
    // Their own backdrop/Escape handlers already implement dismissal.
    // Never stop an emergency or remove an emergency overlay ourselves.
    return visible($('unvox-sos-overlay')) || visible($('uv-dashboard-panel'));
  }
  document.addEventListener('click', event => {
    if (!event.isTrusted || event.defaultPrevented || blocked()) return;
    const t = event.target;
    if (!(t instanceof Element)) return;
    const dialog = customDialog();
    if (dialog) {
      // A native dialog backdrop targets the dialog itself; distinguish its bounds.
      const r = dialog.getBoundingClientRect();
      const outside = !dialog.contains(t) || (t === dialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom));
      if (outside) customClose(dialog);
      return;
    }
    const sense = $('uv-hf-panel');
    if (visible(sense)) {
      if (!t.closest('#uv-companion,#uv-hf-trigger,#uv-hf-panel,#uv-sense-recovery,#uv-sense-restore-open')) senseClose();
      return;
    }
    const workspace = $('uv2-workspace');
    // SENSE supplements the workspace. Opening it must not discard a selected photo.
    if(t.closest('#uv-companion,#uv-hf-trigger,#uv-hf-panel,#uv-sense-recovery,#uv-sense-restore-open,#unvox-sos-trigger,#uv-suite-sos,[data-uv2-link]'))return;
    if (visible(workspace) && !workspace.contains(t)) workspaceClose();
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.repeat || blocked()) return;
    const dialog = customDialog();
    let closed = false;
    if (dialog) closed = customClose(dialog);
    else if (visible($('uv-hf-panel'))) {
      const moveFocus=$('uv-hf-panel').contains(document.activeElement);
      closed=senseClose();
      if(closed&&moveFocus) $('uv-hf-trigger')?.focus();
    }
    else if (visible($('uv2-workspace'))) {
      // Respect MOTION's existing Escape-to-stop-scanning shortcut first.
      if ($('uv2-workspace').querySelector('.uv2-scanned')) {
        $('uv2-stop')?.click();$('uv2-scan')?.focus();
        event.preventDefault();event.stopPropagation();return;
      }
      closed = workspaceClose();
    }
    if (closed) { event.preventDefault(); event.stopPropagation(); }
  }, true);
})();
