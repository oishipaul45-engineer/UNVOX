
(() => {
  function setup() {
    if (document.getElementById('unvox-dashboard-entry')) return;

    const button = document.createElement('button');
    button.id = 'unvox-dashboard-entry';
    button.type = 'button';
    button.textContent = 'UNVOX';
    button.setAttribute('aria-label', 'Open UNVOX dashboard');

    button.addEventListener('click', () => {
      const brand = document.querySelector('header.top .brand');
      if (brand) brand.click();
    });

    document.body.appendChild(button);
  }

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', setup, {once:true});
  else setup();
})();
