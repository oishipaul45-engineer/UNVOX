import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownRight, ArrowRight, AudioLines, Fingerprint, Network } from 'lucide-react';
import './unvox-landing.css';

const UnvoxSculpture = lazy(() => import('./UnvoxSculpture'));

function Landing() {
  return (
    <div className="uv-site">
      <a className="uv-skip" href="#uv-main">Skip to content</a>
      <header className="uv-header">
        <a className="uv-logo" href="#top" aria-label="UNVOX, back to top"><span className="uv-brand-mark">∿</span> UNVOX<span className="uv-logo-dot">.</span></a>
        <nav className="uv-nav" aria-label="Main navigation">
          <a href="#mission">Mission</a>
          <a href="#systems">The system</a>
          <a href="/">Open application <ArrowRight size={15} aria-hidden="true" /></a>
        </nav>
      </header>
      <main id="uv-main">
        <section className="uv-hero" id="top" aria-labelledby="uv-hero-heading">
          <div className="uv-hero-grid" aria-hidden="true" />
          <div className="uv-hero-content">
            <span className="uv-eyebrow"><span className="uv-indicator" /> HUMAN-CENTERED INTELLIGENCE / 2026</span>
            <h1 id="uv-hero-heading">THE WORLD<br /><em>SHOULD</em><br />UNDERSTAND<br />EVERYONE<span className="uv-period">.</span></h1>
            <div className="uv-hero-bottom">
              <div className="uv-description">A voice for every person.<br />An interface that adapts.<br />A community that remembers.</div>
              <a className="uv-main-cta" href="/">Enter UNVOX <ArrowRight size={18} aria-hidden="true" /></a>
            </div>
          </div>
          <div className="uv-art" aria-hidden="true">
            <div className="uv-art-glow" />
            <Suspense fallback={<div className="uv-art-loading" />}><UnvoxSculpture /></Suspense>
            <div className="uv-orbit uv-orbit-one" />
            <div className="uv-orbit uv-orbit-two" />
            <span className="uv-art-caption">FORM / EXPRESSION / CONTINUITY</span>
          </div>
          <div className="uv-side-label" aria-hidden="true">DESIGNED FOR DIFFERENT WAYS OF BEING HUMAN —</div>
          <a className="uv-scroll" href="#mission" aria-label="Explore the mission"><ArrowDownRight size={20} /></a>
        </section>
        <section className="uv-mission" id="mission">
          <span className="uv-section-label">01 / WHY WE EXIST</span>
          <p>Technology has always asked people to <span>adapt to it.</span><br />We think it's time to reverse that.</p>
          <span className="uv-mission-note">UNVOX connects expression, adaptive accessibility and community problem-solving through user-controlled memory.</span>
        </section>
        <section className="uv-systems" id="systems" aria-labelledby="uv-systems-heading">
          <div className="uv-systems-head"><span className="uv-section-label">02 / ONE CONNECTED SYSTEM</span><h2 id="uv-systems-heading">THREE WAYS<br /><em>FORWARD.</em></h2></div>
          <div className="uv-system-list">
            <article className="uv-system"><span className="uv-index">01</span><AudioLines strokeWidth={1.2} /><div><h3>VOICE</h3><p>Communication on your terms. Words, symbols, speech and expressive input—with you in control of the meaning.</p></div><ArrowRight className="uv-system-arrow" /></article>
            <article className="uv-system"><span className="uv-index">02</span><Fingerprint strokeWidth={1.2} /><div><h3>ADAPT</h3><p>Digital experiences shaped around a person's accessibility preferences, remembered with Geniffy.</p></div><ArrowRight className="uv-system-arrow" /></article>
            <article className="uv-system"><span className="uv-index">03</span><Network strokeWidth={1.2} /><div><h3>INSIGHT</h3><p>Community barriers become connected evidence—so problems can be investigated, not forgotten.</p></div><ArrowRight className="uv-system-arrow" /></article>
          </div>
          <a className="uv-bottom-cta" href="/">Explore the working platform <ArrowRight size={18} /></a>
        </section>
      </main>
      <footer className="uv-footer"><span>UNVOX © 2026</span><span>BUILT WITH HUMANITY. REMEMBERED WITH GENIFFY.</span><a href="#top">Back to top ↑</a></footer>
    </div>
  );
}

const root = document.getElementById('unvox-landing-root');
if (root) createRoot(root).render(<Landing />);
