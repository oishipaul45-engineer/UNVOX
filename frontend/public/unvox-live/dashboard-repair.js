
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
      <button type="button" data-uv-page="relay">Relay</button>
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


    // Route dashboard buttons through the application's original navigation.
    function findOriginalPageButton(page) {
      const containers = [
        ...document.querySelectorAll(
          'header.top .nav, header.top nav, .shell .nav'
        )
      ];

      const candidates = [];

      for (const container of containers) {
        candidates.push(...container.querySelectorAll(
          'button, a, [role="button"], [data-go], [data-page], [data-view]'
        ));
      }

      const wanted = page.toLowerCase();

      const match = candidates.find(el => {
        if (el.closest('#uv-dashboard-panel')) return false;

        const label = (
          el.getAttribute('aria-label') ||
          el.textContent ||
          ''
        ).trim().toLowerCase();

        const attributes = [
          'data-go',
          'data-page',
          'data-view',
          'data-route',
          'data-tab'
        ];

        return label === wanted ||
          attributes.some(attr =>
            (el.getAttribute(attr) || '').toLowerCase() === wanted
          );
      });

      return match || null;
    }

    panel.querySelectorAll('[data-uv-page]').forEach(button => {
      button.addEventListener('click', () => {
        const page = button.dataset.uvPage;
        const original = findOriginalPageButton(page);

        if (!original) {
          console.error(
            'UNVOX: Original navigation target not found:',
            page
          );
          alert(
            'UNVOX could not locate the original ' +
            page.toUpperCase() +
            ' page button. Navigation was not changed.'
          );
          return;
        }

        // Programmatic clicks still work on visually hidden navigation.
        original.click();
        if(location.hash!=='#'+page)location.hash=page;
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
