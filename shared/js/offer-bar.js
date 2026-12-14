// Rotating bar for the top of the page. Reads `announcements` (or, failing that, `offers`) that have a
// `bar` line from content.json; an item may set its own `href` and a `showUntil` date (UK). It puts offers running now first ("On now"), and rotates every few seconds.
// Rotation pauses on hover or keyboard focus and has a pause button (WCAG 2.2.2).
import { $, esc } from './format.js';
import { getContent, isoDate, offerClock, offerStatus } from './demo-data-service.js';

const INTERVAL = 5000;

export async function initOfferBar(root = document.querySelector('[data-offer-bar]'), { href = 'offers.html' } = {}) {
  if (!root) return;
  const content = await getContent();
  const clock = offerClock();
  const today = isoDate(clock.date);
  const items = (content.announcements || content.offers || []).filter((o) => o.bar && !(o.showUntil && today > o.showUntil))
    .map((o) => ({ o, live: offerStatus(o, clock.date).active && Boolean(o.schedule) }))
    .sort((a, b) => b.live - a.live);
  if (!items.length) return;

  const track = $('[data-offer-track]', root);
  track.innerHTML = items.map(({ o, live }, i) => `<li class="obar__item${i === 0 ? ' is-current' : ''}"${i === 0 ? '' : ' aria-hidden="true"'}>
      <a class="obar__link" href="${esc(o.href || `${href}#offer-${o.id}`)}"${i === 0 ? '' : ' tabindex="-1"'}>
        ${live ? '<span class="obar__tag obar__tag--live">On now</span>' : o.when ? `<span class="obar__tag">${esc(o.when)}</span>` : ''}
        <span class="obar__text">${esc(o.bar)}</span><span class="obar__arrow" aria-hidden="true">→</span>
      </a></li>`).join('')
    + (clock.preview ? `<li class="obar__preview">Previewing offers for ${esc(clock.date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/London' }))} · <a href="?preview-time=off">Back to now</a></li>` : '');
  if (items.length < 2) return;

  const slides = [...track.querySelectorAll('.obar__item')];
  const toggle = $('[data-offer-toggle]', root);
  const label = $('[data-offer-toggle-label]', root);
  let index = 0; let timer = null; let paused = false; let hovering = false;
  const noun = label.textContent.replace(/^Pause /, ''); // "offers", "announcements"…

  const show = (n) => {
    slides[index].classList.remove('is-current');
    slides[index].setAttribute('aria-hidden', 'true');
    slides[index].querySelector('a').tabIndex = -1;
    index = (n + slides.length) % slides.length;
    slides[index].classList.add('is-current');
    slides[index].removeAttribute('aria-hidden');
    slides[index].querySelector('a').removeAttribute('tabindex');
  };
  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => { stop(); if (!paused && !hovering) timer = setInterval(() => show(index + 1), INTERVAL); };

  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    paused = !paused;
    toggle.setAttribute('aria-pressed', String(paused));
    label.textContent = `${paused ? 'Play' : 'Pause'} ${noun}`;
    root.classList.toggle('is-paused', paused);
    start();
  });
  root.addEventListener('mouseenter', () => { hovering = true; stop(); });
  root.addEventListener('mouseleave', () => { hovering = false; start(); });
  track.addEventListener('focusin', () => { hovering = true; stop(); });
  track.addEventListener('focusout', () => { hovering = false; start(); });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  start();
}
