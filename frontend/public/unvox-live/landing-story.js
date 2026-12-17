
(() => {
  const markup = `
    <div class="uv-story-wrap">
      <section class="uv-story-intro" aria-labelledby="uv-intro-title">
        <div class="uv-eyebrow">Beyond the interface</div>
        <h2 id="uv-intro-title" class="uv-story-title">
          Every voice<br>deserves to<br><em>be understood.</em>
        </h2>
        <p class="uv-story-lead">
          UNVOX is an accessibility-first communication and community
          platform, exploring more inclusive ways for people to
          express themselves, understand their surroundings, and connect.
        </p>
      </section>

      <section class="uv-story-section" aria-labelledby="uv-experiences">
        <div class="uv-eyebrow">The platform / 01?04</div>
        <h2 id="uv-experiences" class="uv-story-heading">
          Different needs.<br><span>One connected space.</span>
        </h2>
        <p class="uv-story-description">
          Four experiences bring communication, accessibility,
          information and personal continuity into one environment.
        </p>

        <div class="uv-story-feature-grid">
          <article class="uv-feature">
            <div class="uv-feature-number">01 / EXPRESS</div>
            <div>
              <h3>Voice</h3>
              <p>Explore communication through gestures and spoken
              interaction, designed for people who communicate differently.</p>
            </div>
          </article>
          <article class="uv-feature">
            <div class="uv-feature-number">02 / PERSONALISE</div>
            <div>
              <h3>Adapt</h3>
              <p>Make the experience work around your accessibility
              preferences, rather than forcing one interface on everyone.</p>
            </div>
          </article>
          <article class="uv-feature">
            <div class="uv-feature-number">03 / UNDERSTAND</div>
            <div>
              <h3>Insight</h3>
              <p>Bring useful accessibility information and
              community experiences into focus.</p>
            </div>
          </article>
          <article class="uv-feature">
            <div class="uv-feature-number">04 / REMEMBER</div>
            <div>
              <h3>Memory</h3>
              <p>Support continuity through saved preferences and
              communication context, with Geniffy-backed memory.</p>
            </div>
          </article>
        </div>
      </section>

      <section class="uv-story-section" aria-labelledby="uv-human">
        <div class="uv-eyebrow">Built around people</div>
        <h2 id="uv-human" class="uv-story-heading">
          Technology should<br>
          <span>meet people where they are.</span>
        </h2>
        <p class="uv-story-description">
          Beyond everyday navigation, UNVOX brings together
          assistive interaction, quick access to emergency options,
          and a more personal experience.
        </p>

        <div class="uv-story-utility">
          <article class="uv-utility">
            <div class="uv-utility-index">01 ? ASSIST</div>
            <h3>SENSE</h3>
            <p>A browser-based voice companion for exploring
            the platform and hearing guidance about its features.</p>
          </article>
          <article class="uv-utility">
            <div class="uv-utility-index">02 ? RESPOND</div>
            <h3>SOS</h3>
            <p>Quick access to emergency calling, message preparation
            and optional location sharing. Delivery is not automatic.</p>
          </article>
          <article class="uv-utility">
            <div class="uv-utility-index">03 ? CONTINUE</div>
            <h3>Personal memory</h3>
            <p>Remember confirmed communication and accessibility
            preferences, so every visit can feel more familiar.</p>
          </article>
        </div>
      </section>

      <section class="uv-story-statement uv-story-wrap">
        <p>Accessibility isn't an extra feature.<br>
        <strong>It's where design begins.</strong></p>
      </section>

      <div class="uv-story-wrap">
        <footer class="uv-story-footer">
          <strong>UNVOX.</strong>
          <span>DESIGNED FOR MORE WAYS TO CONNECT.</span>
        </footer>
      </div>
    </div>
  `;

  function sync() {
    const landing = document.querySelector('section.landing');
    let story = document.getElementById('uv-landing-story');

    if (!landing) {
      if (story) story.remove();
      return;
    }

    if (!story) {
      story = document.createElement('div');
      story.id = 'uv-landing-story';
      story.className = 'uv-story';
      story.innerHTML = markup;
    }

    // UNVOX INTEGRATED REPAIR V1
    const anchor = landing.parentElement?.querySelector('#uv-ability-suite') || landing;
    if (story.previousElementSibling !== anchor) anchor.after(story);
  }

  function boot() {
    sync();
    const root = document.querySelector('#app') || document.body;
    new MutationObserver(sync).observe(root, {
      childList: true,
      subtree: true
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, {once:true});
  } else {
    boot();
  }
})();
