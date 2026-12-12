(() => {
  let isOpen = false;

  function elements() {
    return {
      nav: document.querySelector('header.top .nav'),
      brand: document.querySelector('header.top .brand')
    };
  }

  function sync() {
    const { nav, brand } = elements();
    if (!nav || !brand) return;

    brand.setAttribute('aria-label', 'Open UNVOX dashboard');
    brand.setAttribute('aria-haspopup', 'true');
    brand.setAttribute('aria-expanded', String(isOpen));

    if (!nav.querySelector('.unvox-nav-heading')) {
      const heading = document.createElement('div');
      heading.className = 'unvox-nav-heading';

      const title = document.createElement('span');
      title.textContent = 'UNVOX Dashboard';

      const close = document.createElement('button');
      close.type = 'button';
      close.id = 'unvox-nav-close';
      close.setAttribute('aria-label', 'Close dashboard');
      close.textContent = '\u00d7';

      heading.append(title, close);
      nav.prepend(heading);
    }

    nav.setAttribute('aria-label', 'UNVOX dashboard navigation');
    nav.setAttribute('aria-hidden', String(!isOpen));
    nav.inert = !isOpen;

    let backdrop = document.getElementById('unvox-nav-backdrop');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'unvox-nav-backdrop';
      backdrop.setAttribute('aria-hidden', 'true');
      document.body.appendChild(backdrop);
    }

    backdrop.hidden = !isOpen;
    document.body.classList.toggle('unvox-nav-open', isOpen);
  }

  function openSidebar() {
    isOpen = true;
    sync();
    document.getElementById('unvox-nav-close')?.focus();
  }

  function closeSidebar(restoreFocus = true) {
    isOpen = false;
    sync();
    if (restoreFocus) elements().brand?.focus();
  }

  document.addEventListener('click', event => {
    const brand = event.target.closest?.('header.top .brand');
    if (brand) {
      // The logo now opens the dashboard instead of navigating home.
      event.preventDefault();
      event.stopImmediatePropagation();
      isOpen ? closeSidebar() : openSidebar();
      return;
    }

    if (event.target.closest?.('#unvox-nav-close')) {
      closeSidebar();
      return;
    }

    if (event.target.id === 'unvox-nav-backdrop') {
      closeSidebar();
      return;
    }

    if (event.target.closest?.('header.top .nav [data-go], header.top .nav a')) {
      closeSidebar(false);
    }
  }, true);

  document.addEventListener('keydown', event => {
    if (!isOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeSidebar();
      return;
    }

    if (event.key !== 'Tab') return;

    const nav = elements().nav;
    if (!nav) return;

    const controls = [...nav.querySelectorAll('button, a[href]')]
      .filter(el => !el.disabled && el.getClientRects().length);

    if (!controls.length) return;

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

  function init() {
    sync();

    const app = document.getElementById('app');
    if (app) {
      const observer = new MutationObserver(() => {
        if (elements().nav && elements().brand) sync();
      });
      observer.observe(app, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
