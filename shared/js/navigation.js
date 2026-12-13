// Header navigation, basket count badges and small page-wide behaviours.
import { $, $$ } from './format.js';
import { count, getLines, onChange } from './basket.js';

export function initNavigation() {
  const toggle = $('[data-nav-toggle]');
  const nav = $('[data-nav]');
  if (toggle && nav) {
    const set = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('is-open', open);
      document.body.classList.toggle('nav-open', open);
      if (open) nav.querySelector('a')?.focus();
    };
    toggle.addEventListener('click', () => set(toggle.getAttribute('aria-expanded') !== 'true'));
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) { set(false); toggle.focus(); }
    });
    matchMedia('(min-width:1101px)').addEventListener('change', (e) => { if (e.matches) set(false); });
  }

  const paint = (bump) => {
    const n = count(getLines());
    $$('[data-basket-count]').forEach((el) => {
      el.hidden = n === 0;
      el.textContent = n > 99 ? '99+' : String(n);
      if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    });
  };
  paint(false);
  onChange(() => paint(true));
}

/** Accessible tabs: [role=tablist] with [role=tab][aria-controls]. */
export function initTabs(root = document) {
  $$('[role="tablist"]', root).forEach((list) => {
    const tabs = $$('[role="tab"]', list);
    const select = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
      if (focus) tab.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', (e) => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (d) { e.preventDefault(); select(tabs[(i + d + tabs.length) % tabs.length], true); }
      });
    });
  });
}
