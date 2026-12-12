
(() => {
  function init() {
    if (document.getElementById('uv-dashboard-button')) return;

    const trigger = document.createElement('button');
    trigger.id = 'uv-dashboard-button';
    trigger.type = 'button';
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', 'uv-dashboard-panel');
    trigger.setAttribute('aria-label', 'Open UNVOX dashboard');
    trigger.innerHTML =
      '<span class="uv-logo" aria-hidden="true"></span><span>UNVOX</span>';

    const backdrop = document.createElement('div');
    backdrop.id = 'uv-dashboard-backdrop';
    backdrop.hidden = true;

    const panel = document.createElement('nav');
    panel.id = 'uv-dashboard-panel';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'UNVOX dashboard');

    panel.innerHTML = `
      <div class="uv-dashboard-top">
        <strong>UNVOX</strong>
        <button id="uv-dashboard-close"
          type="button" aria-label="Close dashboard">?</button>
      </div>
      <button type="button" data-uv-page="voice">Voice</button>
      <button type="button" data-uv-page="adapt">Adapt</button>
      <button type="button" data-uv-page="insight">Insight</button>
      <button type="button" data-uv-page="memory">Memory</button>
    `;

    document.body.append(trigger, backdrop, panel);

    function setOpen(open) {
      panel.hidden = !open;
      backdrop.hidden = !open;
      trigger.setAttribute('aria-expanded', String(open));
      trigger.setAttribute('aria-label',
        open ? 'Close UNVOX dashboard' : 'Open UNVOX dashboard');
      if (open) document.getElementById('uv-dashboard-close').focus();
      else trigger.focus();
    }

    trigger.addEventListener('click', () => setOpen(panel.hidden));
    backdrop.addEventListener('click', () => setOpen(false));
    document.getElementById('uv-dashboard-close')
      .addEventListener('click', () => setOpen(false));

    panel.querySelectorAll('[data-uv-page]').forEach(button => {
      button.addEventListener('click', () => {
        const page = button.dataset.uvPage;

        // Use the application's existing route handler.
        const original = document.querySelector(
          'header.top .nav [data-go="' + page + '"]'
        );

        if (original) {
          original.click();
        } else {
          // Fallback for hash-based navigation.
          location.hash = '#' + page;
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        }

        setOpen(false);
      });
    });

    document.addEventListener('keydown', event => {
      if (panel.hidden) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }

      if (event.key !== 'Tab') return;
      const controls = [...panel.querySelectorAll('button')];
      const first = controls[0];
      const last = controls[controls.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
