(() => {
  function initSOS() {
    if (document.getElementById('unvox-sos-trigger')) return;

    const trigger = document.createElement('button');
    trigger.id = 'unvox-sos-trigger';
    trigger.type = 'button';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = '<span class="unvox-sos-light" aria-hidden="true"></span><span>SOS</span>';

    const overlay = document.createElement('div');
    overlay.id = 'unvox-sos-overlay';
    overlay.hidden = true;

    overlay.innerHTML = `
      <section id="unvox-sos-panel"
        role="dialog" aria-modal="true"
        aria-labelledby="unvox-sos-title"
        aria-describedby="unvox-sos-description">
        <div class="unvox-sos-head">
          <h2 id="unvox-sos-title">SOS</h2>
          <button id="unvox-sos-close" type="button"
            aria-label="Close SOS panel">×</button>
        </div>
        <p id="unvox-sos-description">
          Need help without speaking? Choose how to request assistance.
        </p>
        <a class="sos-action sos-danger" href="tel:112">
          Call 112
        </a>

        <label class="sos-label" for="unvox-sos-message">
          Message to share
        </label>
        <textarea id="unvox-sos-message">I feel unsafe and need help. Please contact me as soon as possible.</textarea>

        <label class="sos-label" for="unvox-sos-phone">
          Trusted contact phone number (optional)
        </label>
        <input id="unvox-sos-phone" type="tel"
          autocomplete="off" placeholder="+91XXXXXXXXXX">

        <div class="unvox-sos-actions">
          <button class="sos-action" id="unvox-sos-location" type="button">
            Add my location
          </button>
          <button class="sos-action" id="unvox-sos-sms" type="button">
            Open SMS app
          </button>
          <button class="sos-action" id="unvox-sos-share" type="button">
            Share alert
          </button>
          <button class="sos-action" id="unvox-sos-copy" type="button">
            Copy message
          </button>
        </div>

        <p id="unvox-sos-status" role="status" aria-live="polite"></p>
        <p class="sos-note">
          Opening a dialer or message app does not confirm delivery.
          On configured accounts, SENSE can request an SMS after your confirmation.
          Location is added only when you allow it.
        </p>
      </section>`;

    document.body.append(trigger, overlay);

    const get = id => document.getElementById(id);
    const panel = get('unvox-sos-panel');
    const message = get('unvox-sos-message');
    const status = text => {
      get('unvox-sos-status').textContent = text;
    };

    function openSOS() {
      window.dispatchEvent(new CustomEvent('unvox-media',{detail:'emergency'}));
      overlay.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
      status('');
      get('unvox-sos-close').focus();
    }

    function closeSOS() {
      // Dismissing controls is not consent to stop an alarm.
      const alarm=get('ll-alarm'),stop=get('ll-stop');
      if(alarm?.disabled && stop && !stop.disabled){
        status('Local alarm is active. Use Stop alarm or wait for it to finish before closing.');
        stop.focus();
        return;
      }
      window.dispatchEvent(new CustomEvent('unvox-media',{detail:'release-emergency'}));
      overlay.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
      trigger.focus();
    }

    trigger.addEventListener('click', openSOS);
    get('unvox-sos-close').addEventListener('click', closeSOS);

    overlay.addEventListener('click', event => {
      if (event.target === overlay) closeSOS();
    });

    document.addEventListener('keydown', event => {
      if (overlay.hidden) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeSOS();
        return;
      }

      if (event.key !== 'Tab') return;

      const controls = [...panel.querySelectorAll(
        'a[href],button:not([disabled]),input,textarea,select'
      )].filter(el => el.getClientRects().length);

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

    get('unvox-sos-location').addEventListener('click', () => {
      if (!navigator.geolocation) {
        status('Location is not available on this device.');
        return;
      }

      status('Requesting location permission...');

      navigator.geolocation.getCurrentPosition(
        position => {
          const { latitude, longitude } = position.coords;
          const link = `https://www.google.com/maps?q=${latitude},${longitude}`;
          message.value += `\nMy location: ${link}`;
          status('Location added. Review it before sharing.');
        },
        () => status('Location was not available or permission was denied.'),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    });

    get('unvox-sos-sms').addEventListener('click', () => {
      const phone = get('unvox-sos-phone').value.trim();
      if (!/^\+?[0-9]{7,15}$/.test(phone)) {
        status('Enter a valid trusted contact number, including country code if needed.');
        get('unvox-sos-phone').focus();
        return;
      }
      const uri = `sms:${phone}?body=${encodeURIComponent(message.value)}`;
      status('Opening your SMS app. You must review and send the message there.');
      window.location.href = uri;
    });

    get('unvox-sos-share').addEventListener('click', async () => {
      if (!navigator.share) {
        status('Sharing is unavailable here. Use Copy message instead.');
        return;
      }
      try {
        await navigator.share({ text: message.value });
        status('Sharing dialog completed. Delivery has not been verified.');
      } catch (error) {
        status(error.name === 'AbortError'
          ? 'Sharing cancelled.'
          : 'Sharing failed. Use Copy message instead.');
      }
    });

    get('unvox-sos-copy').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(message.value);
        status('Message copied. Paste it into your chosen messaging app.');
      } catch {
        message.focus();
        message.select();
        status('Select and copy the highlighted message manually.');
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSOS, { once: true });
  } else {
    initSOS();
  }
})();
