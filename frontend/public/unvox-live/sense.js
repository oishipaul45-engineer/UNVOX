(() => {
  const pages = {
    voice: {
      name: 'Voice',
      help: 'Communicate by typing, symbols, speech output, or hand gestures. Confirm a message before saving it.'
    },
    adapt: {
      name: 'Adapt',
      help: 'Choose your language, text size and communication preferences. Save your choices to memory.'
    },
    insight: {
      name: 'Insight',
      help: 'Review private accessibility reports, or submit a report about a barrier.'
    },
    memory: {
      name: 'Memory',
      help: 'Retrieve your previously confirmed messages and accessibility preferences from Geniffy.'
    }
  };

  function init() {
    if (document.getElementById('unvox-sense')) return;

    const skip = document.createElement('a');
    skip.className = 'unvox-skip';
    skip.href = '#unvox-sense-content';
    skip.textContent = 'Skip to main content';

    const toolbar = document.createElement('nav');
    toolbar.id = 'unvox-sense';
    toolbar.setAttribute('aria-label', 'Accessibility tools');

    toolbar.innerHTML = `
      <label for="unvox-sense-page">Accessible navigation</label>
      <select id="unvox-sense-page" aria-label="Choose a UNVOX page">
        <option value="">Choose page</option>
        <option value="voice">Voice</option>
        <option value="adapt">Adapt</option>
        <option value="insight">Insight</option>
        <option value="memory">Memory</option>
      </select>
      <button id="unvox-sense-listen" type="button">Listen to this page</button>
      <button id="unvox-sense-stop" type="button">Stop reading</button>
      <span id="unvox-sense-announcement"
        class="unvox-sense-sr"
        role="status"
        aria-live="polite"></span>
    `;

    const header = document.querySelector('header');
    if (header && header.parentNode) {
      header.after(toolbar);
    } else {
      document.body.prepend(toolbar);
    }
    document.body.prepend(skip);

    const $ = id => document.getElementById(id);
    const announcement = $('unvox-sense-announcement');

    function currentPage() {
      const value = location.hash.replace('#', '').split(/[/?]/)[0];
      return pages[value] ? value : 'voice';
    }

    function syncPage() {
      $('unvox-sense-page').value = currentPage();
      announcement.textContent =
        pages[currentPage()].name + ' page. ' +
        pages[currentPage()].help;
    }

    function speak(text) {
      if (!('speechSynthesis' in window)) {
        announcement.textContent =
          'Browser speech output is unavailable. Use your screen reader.';
        return;
      }
      speechSynthesis.cancel();
      const speech = new SpeechSynthesisUtterance(text);
      speech.lang = 'en-IN';
      speech.rate = 0.9;
      speechSynthesis.speak(speech);
    }

    $('unvox-sense-listen').addEventListener('click', () => {
      const page = pages[currentPage()];
      speak('UNVOX. ' + page.name + '. ' + page.help +
        ' Use the accessible navigation selector to change pages. ' +
        ' Press Tab to move between controls and Enter to activate a button. ' +
        ' An SOS button is available in the navigation.');
    });

    $('unvox-sense-stop').addEventListener('click', () => {
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      announcement.textContent = 'Reading stopped.';
    });

    $('unvox-sense-page').addEventListener('change', event => {
      const page = event.target.value;
      if (!pages[page]) return;

      const existing = document.querySelector(
        '[data-go="' + page + '"]'
      );

      if (existing) existing.click();
      else location.hash = page;

      announcement.textContent = 'Opening ' + pages[page].name;
    });

    skip.addEventListener('click', event => {
      const target = document.querySelector(
        'main, .section, .settings, .insight-tools, .workbench'
      );
      if (!target) return;
      event.preventDefault();
      if (!target.id) target.id = 'unvox-sense-content';
      target.setAttribute('tabindex', '-1');
      target.focus();
    });

    window.addEventListener('hashchange', syncPage);
    syncPage();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
