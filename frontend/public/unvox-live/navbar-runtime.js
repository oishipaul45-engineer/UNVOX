
(() => {
  const set = (element, rules) => {
    if (!element) return;
    for (const [key, value] of Object.entries(rules)) {
      if (element.style.getPropertyValue(key) !== value ||
          element.style.getPropertyPriority(key) !== 'important') {
        element.style.setProperty(key, value, 'important');
      }
    }
  };

  const reset = {
    position: 'fixed',
    top: '0px',
    left: '0px',
    right: 'auto',
    bottom: 'auto',
    transform: 'none',
    translate: 'none',
    margin: '0px',
    'pointer-events': 'auto',
    'z-index': '90010',
    visibility: 'visible'
  };

  function findButton(label) {
    return [...document.querySelectorAll('button')].find(b =>
      b.textContent.trim().toUpperCase().includes(label) &&
      !b.closest('dialog,[role="dialog"],#uv-dashboard-panel')
    );
  }

  function place(node, anchor, x, y) {
    set(node, {left: '0px', top: '0px'});

    const rect = anchor.getBoundingClientRect();

    set(node, {
      left: `${x - rect.left}px`,
      top: `${y - rect.top}px`
    });

    // Correct offsets inherited from transformed containers.
    const actual = anchor.getBoundingClientRect();

    set(node, {
      left: `${parseFloat(node.style.left) + x - actual.left}px`,
      top: `${parseFloat(node.style.top) + y - actual.top}px`
    });
  }

  function align() {
    const header = document.querySelector('header.top');
    if (!header) return;

    const sense = document.querySelector('#uv-companion');
    const senseButton = sense?.querySelector('button') ||
      findButton('SENSE');

    const sos = findButton('SOS');
    const account = header.querySelector('.account');
    const logo = document.querySelector('#uv-dashboard-button');

    if (!senseButton || !sos || !account) return;

    // Remove the box without removing its working controls.
    set(header, {
      position: 'absolute',
      top: '0px',
      left: '0px',
      right: '0px',
      bottom: 'auto',
      height: '0px',
      'min-height': '0px',
      padding: '0px',
      margin: '0px',
      background: 'transparent',
      border: 'none',
      'box-shadow': 'none',
      'backdrop-filter': 'none',
      overflow: 'visible',
      transform: 'none',
      'pointer-events': 'none',
      'z-index': '50000'
    });

    const senseNode = sense || senseButton;

    set(senseNode, {
      ...reset,
      width: 'max-content',
      height: 'auto',
      overflow: 'visible'
    });

    if (senseButton !== senseNode) {
      set(senseButton, {
        position: 'relative',
        inset: 'auto',
        transform: 'none',
        translate: 'none',
        margin: '0px'
      });
    }

    set(sos, reset);
    set(account, reset);

    // UNVOX_MOBILE_HEADER_V1: four separate tap targets on phones.
    if (window.matchMedia('(max-width: 650px)').matches) {
      const margin = 10, gap = 6;
      const width = document.documentElement.clientWidth;
      const slot = Math.floor((width - 2 * margin - 3 * gap) / 4);
      const mobileControls = [[logo, logo], [senseNode, senseButton], [sos, sos], [account, account]];
      mobileControls.forEach(([node, anchor], i) => {
        if (!node || !anchor) return;
        set(node, {...reset, visibility:'visible', 'z-index':'90010'});
        place(node, anchor, margin + i * (slot + gap), 12);
      });
      return;
    }

    const controls = [
      [account, account],
      [sos, sos],
      [senseNode, senseButton]
    ];

    const gap = 18;
    const margin = 28;
    const pageTop = header.getBoundingClientRect().top;
    const centerY = pageTop + 48;

    let right = document.documentElement.clientWidth - margin;

    for (const [node, anchor] of controls) {
      const rect = anchor.getBoundingClientRect();
      const x = right - rect.width;
      const y = centerY - rect.height / 2;

      place(node, anchor, x, y);
      right = x - gap;
    }

    if (logo) {
      set(logo, {
        ...reset,
        'z-index': '90000'
      });

      const rect = logo.getBoundingClientRect();
      place(logo, logo, margin, centerY - rect.height / 2);
    }
  }

  let scheduled = false;

  function schedule() {
    if (scheduled) return;
    scheduled = true;

    requestAnimationFrame(() => {
      scheduled = false;
      align();
    });
  }

  function init() {
    schedule();

    new MutationObserver(schedule).observe(document.body, {
      childList: true,
      subtree: true
    });

    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, {passive: true});
    window.addEventListener('load', schedule);

    // Handle asynchronously loaded account and companion controls.
    setTimeout(schedule, 500);
    setTimeout(schedule, 1500);
    setTimeout(schedule, 3000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, {once:true});
  } else {
    init();
  }
})();
