
(() => {
  function alignSOS() {
    const known = document.querySelector(
      '#unvox-sos, #uv-sos-trigger, .uv-sos-trigger'
    );

    const candidates = [...document.querySelectorAll('button')];
    const byLabel = candidates.find(button =>
      button.textContent.trim().toUpperCase() === 'SOS' &&
      !button.closest('[role="dialog"], dialog')
    );

    const trigger = byLabel || known;

    if (trigger) trigger.classList.add('uv-floating-sos');
  }

  function start() {
    alignSOS();
    const observer = new MutationObserver(alignSOS);
    observer.observe(document.body, {childList:true, subtree:true});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, {once:true});
  } else {
    start();
  }
})();
