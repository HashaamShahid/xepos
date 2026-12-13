// Generic form validation and demo submission for enquiry, contact, newsletter,
// booking and gift card forms. Rules are named on the field: data-rules="required email".
import { $, $$, esc } from './format.js';
import { normalisePostcode } from './demo-data-service.js';

const label = (el) => el.dataset.label || el.closest('.field')?.querySelector('label,span')?.textContent.replace('*', '').trim().toLowerCase() || 'this field';

export const RULES = {
  required: (v, el) => (el.type === 'checkbox' ? el.checked : v.trim() !== '') || el.dataset.msgRequired || `Enter ${label(el)}`,
  name: (v) => v.trim() === '' || v.trim().length >= 2 || 'Enter your full name',
  email: (v) => v.trim() === '' || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) || 'Enter an email address, for example name@example.com',
  phone: (v) => v.trim() === '' || /^(?:\+44\s?|0)\d{2,4}\s?\d{3,4}\s?\d{3,4}$/.test(v.trim()) || 'Enter a UK phone number, for example 07700 900123',
  postcode: (v) => v.trim() === '' || Boolean(normalisePostcode(v)) || 'Enter a full UK postcode, for example W1U 6AB',
  future: (v) => v === '' || v >= new Date().toISOString().slice(0, 10) || 'Choose a date from today onwards',
  range: (v, el) => {
    if (v === '') return true;
    const n = Number(v); const min = Number(el.min || -Infinity); const max = Number(el.max || Infinity);
    return (n >= min && n <= max) || `Enter a number from ${el.min} to ${el.max}`;
  }
};

/** Validate one field. Returns the error message or ''. Hidden fields are skipped. */
export function checkField(el) {
  if (el.closest('[hidden]') || el.disabled) return '';
  const rules = (el.dataset.rules || '').split(/\s+/).filter(Boolean);
  for (const r of rules) {
    const res = RULES[r]?.(el.value ?? '', el);
    if (res !== true && res !== undefined) return res;
  }
  return '';
}

function paintField(el, msg) {
  const field = el.closest('.field, .check') || el.parentElement;
  field.classList.toggle('is-invalid', Boolean(msg));
  let err = field.querySelector('.field__error');
  if (msg && !err) {
    err = document.createElement('p');
    err.className = 'field__error';
    err.id = `${el.id || el.name}-error`;
    field.append(err);
  }
  if (err) { err.textContent = msg; err.hidden = !msg; }
  if (msg) { el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', err.id); }
  else { el.removeAttribute('aria-invalid'); }
}

/** Check every field with rules. Paints errors and an optional [data-error-summary]. */
export function validateForm(form) {
  const errors = [];
  $$('[data-rules]', form).forEach((el) => {
    const msg = checkField(el);
    paintField(el, msg);
    if (msg) errors.push({ el, msg });
  });
  const summary = $('[data-error-summary]', form);
  if (summary) {
    summary.hidden = !errors.length;
    summary.innerHTML = errors.length ? `<h2>There ${errors.length === 1 ? 'is a problem' : `are ${errors.length} problems`}</h2><ul>${errors.map((e) => `<li><a href="#${esc(e.el.id)}">${esc(e.msg)}</a></li>`).join('')}</ul>` : '';
  }
  return errors;
}

/** Live re-checking once a field has been touched, plus character counters ([data-count-for]). */
export function enhanceForm(form) {
  form.noValidate = true;
  form.addEventListener('input', (e) => { if (e.target.matches('[aria-invalid="true"]')) paintField(e.target, checkField(e.target)); });
  form.addEventListener('change', (e) => { if (e.target.matches('[data-rules]') && e.target.getAttribute('aria-invalid')) paintField(e.target, checkField(e.target)); });
  form.addEventListener('focusout', (e) => { if (e.target.matches('[data-rules]') && e.target.value) paintField(e.target, checkField(e.target)); });
  $$('[data-count-for]', form).forEach((out) => {
    const el = form.elements[out.dataset.countFor];
    const max = Number(el.maxLength);
    const paint = () => { out.textContent = `${el.value.length} of ${max} characters`; };
    el.addEventListener('input', paint); paint();
  });
  $('[data-error-summary]', form)?.addEventListener('click', (e) => {
    const a = e.target.closest('a'); if (!a) return;
    e.preventDefault(); document.getElementById(a.getAttribute('href').slice(1))?.focus();
  });
}

/**
 * Validates on submit, shows a loading state, calls onSubmit(data) and swaps in the
 * [data-success] panel. Used by every demo enquiry form.
 */
export function initForm(form, { onSubmit, onSuccess } = {}) {
  if (!form) return;
  enhanceForm(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errors = validateForm(form);
    if (errors.length) {
      const summary = $('[data-error-summary]', form);
      if (summary && !summary.hidden) { summary.tabIndex = -1; summary.focus(); } else errors[0].el.focus();
      return;
    }
    const btn = $('button[type="submit"]', form);
    btn?.classList.add('is-loading'); btn && (btn.disabled = true);
    try {
      const res = await onSubmit?.(Object.fromEntries(new FormData(form)));
      const success = form.parentElement.querySelector('[data-success]');
      if (success) {
        form.hidden = true;
        success.hidden = false;
        success.focus();
      }
      onSuccess?.(res, success);
    } finally {
      btn?.classList.remove('is-loading'); btn && (btn.disabled = false);
    }
  });
}
