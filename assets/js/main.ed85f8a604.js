// Campaign client. Patterns adapted from the verified ThreeUI source:
// motion-ready + IntersectionObserver reveals, rAF-throttled clamped parallax,
// in-view toggling, image dialog with backdrop click to close.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const runtime = JSON.parse($('#campaign-runtime').textContent);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const desktop = matchMedia('(min-width: 1024px)');
const finePointer = matchMedia('(pointer: fine)');
document.documentElement.classList.add('js');

/* ---------- Reveal + in-view (reference pattern) ---------- */
if (!reduced.matches && 'IntersectionObserver' in window) {
  document.body.classList.add('motion-ready');
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
  }), { threshold: 0.12 });
  $$('.reveal').forEach((el) => io.observe(el));
  const iv = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in-view', e.isIntersecting)), { threshold: 0.08 });
  $$('.gallery-item').forEach((el) => iv.observe(el));
}

/* ---------- Hero journey (reference: updateScroll) ----------
   Desktop: the hero is pinned inside .hero-journey; n is progress through the pin.
   Mobile/tablet: no pin; n is how far the compact scene has scrolled out. Native scroll throughout. */
const journey = $('[data-hero-journey]');
const hero = $('[data-hero]');
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const between = (n, a, b) => clamp01((n - a) / (b - a));
const motionOn = () => !reduced.matches;
const HERO_VARS = ['--p', '--copy-exit', '--departure'];
let lastN = -1;
function updateScroll() {
  if (!motionOn()) {
    if (lastN !== -2) { HERO_VARS.forEach((v) => hero.style.setProperty(v, '0')); lastN = -2; }
    return;
  }
  let n, exit, dep;
  if (desktop.matches) {
    const span = journey.offsetHeight - hero.offsetHeight;
    n = span > 0 ? clamp01((scrollY - journey.offsetTop) / span) : 0;
    exit = between(n, 0.34, 0.74);
    dep = between(n, 0.5, 0.95);
  } else {
    const scene = hero.firstElementChild.offsetHeight;
    n = clamp01((scrollY - journey.offsetTop) / scene);
    exit = between(n, 0.5, 1);
    dep = between(n, 0.25, 0.9);
  }
  if (Math.abs(n - lastN) < 0.0005) return;
  lastN = n;
  hero.style.setProperty('--p', n.toFixed(4));
  hero.style.setProperty('--copy-exit', exit.toFixed(4));
  hero.style.setProperty('--departure', dep.toFixed(4));
}

/* Near plate: attach its deferred sources after load, only when motion is on. */
function loadNearPlate() {
  if (!motionOn()) return;
  const pic = $('[data-near-plate]');
  if (!pic || pic.dataset.loaded) return;
  pic.dataset.loaded = '1';
  const img = $('img', pic);
  img.addEventListener('load', () => pic.parentElement.classList.add('ready'), { once: true });
  const sources = $$('source', pic);
  sources.forEach((s) => { s.srcset = s.dataset.srcset; });
  img.src = sources[sources.length - 1].dataset.srcset.split(' ')[0];
}
if (document.readyState === 'complete') setTimeout(loadNearPlate, 300);
else addEventListener('load', () => setTimeout(loadNearPlate, 300), { once: true });

/* Gallery frames: subtle clamped parallax, desktop + fine pointer only. */
const parallaxEls = $$('[data-parallax]');
const parallaxOn = () => desktop.matches && finePointer.matches && motionOn();
function updateParallax() {
  if (!parallaxOn()) { parallaxEls.forEach((el) => { el.style.transform = ''; }); return; }
  parallaxEls.forEach((el) => {
    const frame = el.closest('.frame').getBoundingClientRect();
    if (frame.bottom < 0 || frame.top > innerHeight) return;
    const limit = frame.height * 0.035; // stays inside the 1.08 scale margin
    const shift = Math.max(-limit, Math.min(limit, (innerHeight / 2 - frame.top - frame.height / 2) * Number(el.dataset.parallax)));
    el.style.transform = `translate3d(0,${shift.toFixed(1)}px,0)`;
  });
}
let ticking = false;
function onFrame() { ticking = false; updateScroll(); updateParallax(); }
const requestFrame = () => { if (!ticking) { ticking = true; requestAnimationFrame(onFrame); } };
addEventListener('scroll', requestFrame, { passive: true });
addEventListener('resize', () => { lastN = -1; requestFrame(); }, { passive: true });
reduced.addEventListener('change', () => { lastN = -1; loadNearPlate(); requestFrame(); });
desktop.addEventListener('change', () => { lastN = -1; requestFrame(); });
onFrame();

/* ---------- Dialogs ---------- */
function openDialog(dlg, trigger) {
  dlg._trigger = trigger || document.activeElement;
  dlg.showModal();
}
$$('dialog').forEach((dlg) => {
  $$('[data-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
  dlg.addEventListener('click', (e) => { // backdrop click (reference behaviour)
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });
  dlg.addEventListener('close', () => { const t = dlg._trigger; if (t && document.contains(t)) t.focus({ preventScroll: true }); });
});

/* Privacy: on-page dialog, form inputs remain untouched */
const privacy = $('#privacy');
$$('[data-open-privacy]').forEach((b) => b.addEventListener('click', () => openDialog(privacy, b)));

/* ---------- Gallery: swipe track with prev/next + indicator (mobile) ---------- */
const track = $('#gallery-track');
const slides = $$('.gallery-item', track);
const current = $('[data-gallery-current]');
const prevBtn = $('[data-gallery-prev]');
const nextBtn = $('[data-gallery-next]');
let slideIndex = 0;
const pad2 = (n) => String(n).padStart(2, '0');
function setIndicator(i) {
  slideIndex = i;
  current.textContent = pad2(i + 1);
  prevBtn.disabled = i === 0;
  nextBtn.disabled = i === slides.length - 1;
}
function nearestSlide() {
  const left = track.getBoundingClientRect().left + parseFloat(getComputedStyle(track).paddingLeft);
  let best = 0, bestD = Infinity;
  slides.forEach((s, i) => { const d = Math.abs(s.getBoundingClientRect().left - left); if (d < bestD) { bestD = d; best = i; } });
  return best;
}
let scrollRaf = 0;
track.addEventListener('scroll', () => { cancelAnimationFrame(scrollRaf); scrollRaf = requestAnimationFrame(() => setIndicator(nearestSlide())); }, { passive: true });
function goTo(i) {
  i = Math.max(0, Math.min(slides.length - 1, i));
  const delta = slides[i].getBoundingClientRect().left - slides[slideIndex].getBoundingClientRect().left;
  track.scrollBy({ left: delta, behavior: reduced.matches ? 'auto' : 'smooth' });
  setIndicator(i);
}
prevBtn.addEventListener('click', () => goTo(slideIndex - 1));
nextBtn.addEventListener('click', () => goTo(slideIndex + 1));
track.addEventListener('keydown', (e) => {
  if (desktop.matches) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); goTo(slideIndex + 1); slides[slideIndex].querySelector('button').focus({ preventScroll: true }); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(slideIndex - 1); slides[slideIndex].querySelector('button').focus({ preventScroll: true }); }
});
setIndicator(0);

/* ---------- Lightbox: fullscreen dialog with keyboard navigation ---------- */
const lb = $('#lightbox');
const lbImg = $('[data-lb-img]', lb);
const lbAvif = $('[data-lb-avif]', lb);
const openers = $$('.gallery-open');
let lbIndex = 0;
function showInLightbox(i) {
  lbIndex = (i + openers.length) % openers.length;
  const b = openers[lbIndex].dataset;
  lbAvif.srcset = b.fullAvif;
  lbImg.src = b.fullWebp; lbImg.alt = b.alt; lbImg.width = +b.w; lbImg.height = +b.h;
  $('[data-lb-caption]', lb).textContent = b.caption;
  $('[data-lb-count]', lb).textContent = `${pad2(lbIndex + 1)} / ${pad2(openers.length)}`;
}
openers.forEach((b, i) => b.addEventListener('click', () => { showInLightbox(i); openDialog(lb, b); }));
$('[data-lb-prev]', lb).addEventListener('click', () => showInLightbox(lbIndex - 1));
$('[data-lb-next]', lb).addEventListener('click', () => showInLightbox(lbIndex + 1));
lb.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') { e.preventDefault(); showInLightbox(lbIndex + 1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); showInLightbox(lbIndex - 1); }
});
lb.addEventListener('close', () => { // return focus to the slide the visitor ended on
  lb._trigger = openers[lbIndex];
  if (!desktop.matches) { slides[lbIndex].scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'auto' }); setIndicator(lbIndex); }
}, { capture: true });

/* ---------- Analytics consent (separate from enquiry consent) ---------- */
const CONSENT_KEY = `consent:${runtime.campaignId}:measurement`;
const consentBar = $('[data-consent-bar]');
function getConsent() { try { return localStorage.getItem(CONSENT_KEY); } catch { return null; } }
function setConsent(v) { try { localStorage.setItem(CONSENT_KEY, v); } catch {} if (consentBar) consentBar.hidden = true; if (v === 'granted') loadPixel(); updateSticky(); }
function measurementAllowed() { return !!runtime.pixel && (!runtime.requireConsent || getConsent() === 'granted'); }
if (runtime.pixel && consentBar) {
  if (!getConsent() && runtime.requireConsent) {
    // Desktop: show at once. Mobile: wait for the first scroll so it never covers the first-screen form.
    const show = () => { if (!getConsent()) { consentBar.hidden = false; queueMicrotask(updateSticky); } };
    if (desktop.matches) show();
    else addEventListener('scroll', function once() { if (scrollY > 120) { removeEventListener('scroll', once); show(); } }, { passive: true });
  }
  $$('[data-consent]', consentBar).forEach((b) => b.addEventListener('click', () => setConsent(b.dataset.consent)));
  $$('[data-open-consent]').forEach((b) => b.addEventListener('click', () => { consentBar.hidden = false; $('[data-consent]', consentBar).focus(); }));
}
let pixelLoaded = false;
function loadPixel() {
  if (pixelLoaded || !measurementAllowed()) return;
  pixelLoaded = true;
  if (runtime.pixel.stub) { // explicit test mode: record instead of contacting Meta
    window.__pixelEvents = window.__pixelEvents || [];
    window.fbq = (...args) => window.__pixelEvents.push(args);
    window.fbq('init', runtime.pixel.id);
    return;
  }
  /* Standard Meta Pixel loader, loaded only after consent. No PageView parameters carry identity. */
  !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  window.fbq('init', runtime.pixel.id);
  window.fbq('track', 'PageView');
}
if (measurementAllowed()) loadPixel();

/* ---------- Desktop sticky header form: only when the whole panel fits the viewport ---------- */
const headerPanel = $('#form-h-panel');
const shellEl = $('.shell');
function updateStickyFit() {
  // The panel holds one position through the hero (sticky top == its starting offset), centred
  // in the viewport and clear of the preview ribbon. Sticky only when the whole panel fits.
  const fits = desktop.matches && headerPanel.offsetHeight + 40 <= innerHeight;
  headerPanel.classList.toggle('fits', fits);
  const ribbon = 0;
  const top = fits ? Math.max(ribbon + 16, Math.round((innerHeight - headerPanel.offsetHeight) / 2)) : ribbon + 16;
  shellEl.style.setProperty('--form-top', `${top}px`);
}
desktop.addEventListener('change', updateStickyFit);
addEventListener('resize', updateStickyFit, { passive: true });
updateStickyFit();

/* ---------- Mobile sticky CTA ---------- */
const sticky = $('[data-sticky-cta]');
const panels = [$('#form-h-panel'), $('#form-f-panel')];
const panelVisible = new Map(panels.map((p) => [p, false]));
let inputFocused = false, keyboardOpen = false, converted = false;
function updateSticky() {
  const anyFormVisible = [...panelVisible.values()].some(Boolean);
  const consentOpen = consentBar && !consentBar.hidden;
  sticky.hidden = anyFormVisible || inputFocused || keyboardOpen || converted || consentOpen || document.querySelector('dialog[open]') !== null;
}
if ('IntersectionObserver' in window) {
  const pio = new IntersectionObserver((es) => { es.forEach((e) => panelVisible.set(e.target, e.isIntersecting)); updateSticky(); }, { threshold: 0, rootMargin: '0px 0px -10% 0px' });
  panels.forEach((p) => pio.observe(p));
}
document.addEventListener('focusin', (e) => { inputFocused = e.target.matches('input, select, textarea'); updateSticky(); });
document.addEventListener('focusout', () => { setTimeout(() => { inputFocused = document.activeElement?.matches?.('input, select, textarea') ?? false; updateSticky(); }, 50); });
if (window.visualViewport) {
  visualViewport.addEventListener('resize', () => { keyboardOpen = visualViewport.height < innerHeight * 0.75; updateSticky(); });
}
desktop.addEventListener('change', updateSticky);
$$('dialog').forEach((d) => d.addEventListener('close', updateSticky));
$('[data-scroll-to-form]').addEventListener('click', () => {
  const p = panels[0];
  // Desktop: the header form lives in the opening composition, so return to the top of the page.
  if (desktop.matches) scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' });
  else p.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' });
  p.focus({ preventScroll: true });
});

/* ---------- Lead forms (both share this logic and the same endpoint) ---------- */
const startedAt = performance.now();
const attribution = (() => {
  const q = new URLSearchParams(location.search);
  const out = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid']) if (q.get(k)) out[k] = q.get(k).slice(0, 200);
  return out;
})();
const readCookie = (n) => document.cookie.split('; ').find((c) => c.startsWith(n + '='))?.split('=')[1];

const MESSAGES = {
  fullName: 'Enter your full name.',
  email: 'Enter a valid email address, like name@example.com.',
  phone: 'Enter a phone number with its country code.',
  budget: 'Choose a budget range.',
  consent: 'Please confirm you agree to be contacted.',
};
const FIELD_IDS = { fullName: 'name', email: 'email', phone: 'phone', budget: 'budget', consent: 'consent' };

function setFieldError(form, field, msg) {
  const v = form.dataset.form;
  const input = $(`#${FIELD_IDS[field]}-${v}`, form);
  const err = $(`#${FIELD_IDS[field]}-err-${v}`, form);
  if (!input || !err) return;
  if (msg) { input.setAttribute('aria-invalid', 'true'); err.textContent = msg; err.hidden = false; }
  else { input.removeAttribute('aria-invalid'); err.textContent = ''; err.hidden = true; }
}
function clientValidate(data) {
  const e = {};
  if (data.fullName.trim().length < 2) e.fullName = MESSAGES.fullName;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email.trim())) e.email = MESSAGES.email;
  if ((data.phone.match(/\d/g) || []).length < 6) e.phone = MESSAGES.phone;
  if (!data.budget) e.budget = MESSAGES.budget;
  if (!data.consent) e.consent = MESSAGES.consent;
  return e;
}
function showStatus(form, msg) {
  const s = $('.form-status', form);
  if (!msg) { s.hidden = true; s.textContent = ''; return; }
  s.textContent = msg; s.hidden = false;
}
function setBusy(form, busy) {
  const b = $('button[type=submit]', form);
  const label = $('.submit-label', b);
  if (!b.dataset.label) b.dataset.label = label.textContent;
  b.setAttribute('aria-disabled', String(busy));
  form.setAttribute('aria-busy', String(busy));
  label.textContent = busy ? 'Sending…' : b.dataset.label;
}
function newKey() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`; }

function markConverted() {
  converted = true;
  $$('.lead-form').forEach((f) => {
    f.hidden = true;
    const ty = $(`#thanks-${f.dataset.form}`);
    ty.hidden = false;
  });
  $('#form-h-panel .form-intro')?.setAttribute('hidden', '');
  updateSticky();
}

/* Static hosting (no server): post the enquiry to an email relay that forwards it to the sales inbox.
   The thank-you shows only after the relay confirms it accepted the message. */
const sending = new WeakSet();
async function sendByEmail(form, data) {
  if (sending.has(form)) return; // duplicate-submission guard
  if (data.website) { markConverted(); return; } // honeypot filled: a bot, drop silently
  const opt = (name) => form.elements[name]?.selectedOptions?.[0]?.textContent.trim() || '';
  const raw = data.phone.trim();
  const phone = raw.startsWith('+') ? raw : `${opt('dialCountry').split(' ')[0]} ${raw}`;
  const w3 = runtime.staticForm.provider === 'web3forms';
  const body = {
    ...(w3
      ? { access_key: runtime.staticForm.accessKey, subject: runtime.staticForm.subject, from_name: 'Abu Dhabi landing page', botcheck: '' }
      : { _subject: runtime.staticForm.subject, _template: 'table', _captcha: 'false', _honey: '' }),
    'Full name': data.fullName.trim(),
    Email: data.email.trim(),
    Phone: phone,
    'Budget (USD)': opt('budget'),
    'Consent to contact': 'Yes',
    Form: form.dataset.form === 'h' ? 'Top of page' : 'Bottom of page',
    Page: location.origin + location.pathname,
    Source: Object.entries(attribution).map(([k, v]) => `${k}=${v}`).join(', ') || 'direct',
    'Submitted at': new Date().toISOString(),
  };
  sending.add(form);
  setBusy(form, true);
  const ctrl = new AbortController();
  // The relay can take 30-60 s to answer, so wait up to 90 s and say so after a few seconds.
  const timer = setTimeout(() => ctrl.abort(), 90000);
  const label = $('.submit-label', form);
  const slow = setTimeout(() => { label.textContent = 'Still sending, please wait…'; }, 6000);
  try {
    const res = await fetch(runtime.staticForm.url, {
      method: 'POST',
      // Web3Forms rejects CORS preflights, so send FormData (a "simple" request, no preflight).
      headers: w3 ? { accept: 'application/json' } : { 'content-type': 'application/json', accept: 'application/json' },
      body: w3 ? Object.entries(body).reduce((fd, [k, v]) => (fd.append(k, v), fd), new FormData()) : JSON.stringify(body),
      signal: ctrl.signal,
      credentials: 'omit',
    });
    let out = null;
    try { out = await res.json(); } catch {}
    if (res.ok && String(out?.success) === 'true') {
      markConverted();
      $(`#thanks-${form.dataset.form} h3`).focus();
      return;
    }
    showStatus(form, 'We couldn’t send your request just now. Your details are still here. Please try again, or call us on +971 50 507 4686.');
  } catch (err) {
    showStatus(form, err?.name === 'AbortError'
      ? 'This is taking longer than usual, so we couldn’t confirm your request. Please try again, or call us on +971 50 507 4686.'
      : 'Connection problem. Your details are still here. Please check your connection and try again.');
  } finally {
    clearTimeout(timer);
    clearTimeout(slow);
    sending.delete(form);
    setBusy(form, false);
  }
}

$$('.lead-form').forEach((form) => {
  let inFlight = false;
  form.dataset.key = newKey();
  // Clear a field's error as soon as it is corrected.
  form.addEventListener('input', (e) => {
    const name = e.target.name;
    if (name === 'dialCountry') return setFieldError(form, 'phone', '');
    if (FIELD_IDS[name] && e.target.getAttribute('aria-invalid') === 'true') setFieldError(form, name, '');
  });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (inFlight) return; // duplicate-submission guard
    const fd = new FormData(form);
    const data = {
      campaign: runtime.campaignId,
      fullName: fd.get('fullName') || '',
      email: fd.get('email') || '',
      dialCountry: fd.get('dialCountry') || '',
      phone: fd.get('phone') || '',
      budget: fd.get('budget') || '',
      consent: fd.get('consent') === 'yes',
      website: fd.get('website') || '',
    };
    showStatus(form, '');
    Object.keys(FIELD_IDS).forEach((f) => setFieldError(form, f, ''));
    const errors = clientValidate(data);
    if (Object.keys(errors).length) {
      Object.entries(errors).forEach(([f, m]) => setFieldError(form, f, m));
      const first = Object.keys(FIELD_IDS).find((f) => errors[f]);
      $(`#${FIELD_IDS[first]}-${form.dataset.form}`, form).focus();
      return; // no Lead event on validation failure
    }
    if (!runtime.endpoint && runtime.staticForm) return sendByEmail(form, data);
    if (!runtime.endpoint) {
      // Static preview with no delivery configured: nothing is stored or sent.
      showStatus(form, 'Preview only: this form is not connected yet, so your details were not sent or saved.');
      $('.form-status', form).scrollIntoView({ block: 'center', behavior: reduced.matches ? 'auto' : 'smooth' });
      return;
    }
    const allowed = measurementAllowed();
    const payload = {
      ...data,
      idempotencyKey: form.dataset.key,
      elapsedMs: Math.round(performance.now() - startedAt),
      pageUrl: location.origin + location.pathname,
      attribution,
      measurementConsent: allowed,
      fbp: allowed ? readCookie('_fbp') || null : null,
      fbc: allowed ? readCookie('_fbc') || (attribution.fbclid ? `fb.1.${Date.now()}.${attribution.fbclid}` : null) : null,
    };
    inFlight = true;
    setBusy(form, true);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(runtime.endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
        credentials: 'same-origin',
      });
      let body = null;
      try { body = await res.json(); } catch {}
      if (res.ok && body?.ok) {
        // Server accepted AND stored the lead. Only now: thank-you + Lead event.
        markConverted();
        $(`#thanks-${form.dataset.form} h3`).focus();
        if (body.track && body.eventId && measurementAllowed() && typeof window.fbq === 'function') {
          window.fbq('track', 'Lead', { campaign_id: runtime.campaignId }, { eventID: body.eventId });
        }
        return;
      }
      if (res.status === 422 && body?.errors) {
        Object.entries(body.errors).forEach(([f, m]) => setFieldError(form, f, m));
        const first = Object.keys(FIELD_IDS).find((f) => body.errors[f]);
        if (first) $(`#${FIELD_IDS[first]}-${form.dataset.form}`, form).focus();
        return;
      }
      if (res.status === 429) { showStatus(form, 'Too many attempts. Please wait a minute and try again. Your details are still here.'); return; }
      showStatus(form, 'We couldn’t send your request just now. Your details are still here. Please try again.');
    } catch {
      showStatus(form, 'Connection problem. Your details are still here. Please check your connection and try again.');
    } finally {
      clearTimeout(timer);
      inFlight = false;
      if (!converted) setBusy(form, false);
    }
  });
});
updateSticky();
