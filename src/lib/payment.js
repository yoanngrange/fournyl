// Payment of the market study (basket, 1 to 5 communes, one price) through a Stripe Payment Link: no server,
// no account. Stripe hosts the payment page, emails the invoice, then sends the buyer back to
// /panier/?paye=<Checkout Session id>. See docs/OPERATIONS.md ("Payment") for the Stripe settings.
//
// The site cannot check a payment without a server: the export is unlocked in this browser on the way back from
// Stripe. That is accepted (Dec 2026): the study only gathers figures that the commune pages already show for free.
//
// A paid study holds up to MAX_BASKET communes: after paying, the buyer can still add communes until the study is
// full. Swapping a commune for another one that would make more than MAX_BASKET in total asks for a new study.

import { MAX_BASKET } from './basket.js';

/**
 * 'off': free during the launch (no payment asked). 'test': Stripe test mode (test cards only). 'live': real payments.
 * A link left empty switches its mode off.
 */
export const PAYMENT_MODE = 'off';
const LINKS = {
  test: 'https://buy.stripe.com/test_dRmeVc8ixesA5an9817kc00', // Stripe test mode (Vraie Forêt), Dec 14, 2026
  live: '', // https://buy.stripe.com/…
};

const MODE_KEY = 'fournyl.payment-mode'; // per-browser override, set with ?paiement=test|live|off
const PAID_KEY = 'fournyl.paid';
const PENDING_KEY = 'fournyl.payment-pending';

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: nothing kept */
  }
};

/** Mode in force in this browser: ?paiement=… (kept) overrides PAYMENT_MODE, so the test flow can be tried online. */
export function paymentMode() {
  const asked = new URLSearchParams(location.search).get('paiement');
  if (asked === 'test' || asked === 'live') write(MODE_KEY, asked);
  if (asked === 'off') write(MODE_KEY, null);
  const mode = read(MODE_KEY, null) || PAYMENT_MODE;
  return mode !== 'off' && LINKS[mode] ? mode : 'off';
}

const sameSet = (codes) => [...new Set(codes)].sort();

/** The paid study (of this mode) that can hold these communes, or null. */
function paidStudyFor(codes, mode) {
  const want = sameSet(codes);
  return (
    read(PAID_KEY, []).find((s) => s.mode === mode && new Set([...s.codes, ...want]).size <= MAX_BASKET) || null
  );
}

/** Is the export of these communes paid for (always true when no payment is asked)? Grows the paid study if needed. */
export function isPaid(codes, mode = paymentMode()) {
  if (mode === 'off') return true;
  const study = paidStudyFor(codes, mode);
  if (!study) return false;
  const merged = sameSet([...study.codes, ...codes]);
  if (merged.length !== study.codes.length) {
    write(PAID_KEY, read(PAID_KEY, []).map((s) => (s.session === study.session ? { ...s, codes: merged } : s)));
  }
  return true;
}

/** Address of the Stripe payment page for this basket (the communes travel as the client reference). */
export function paymentUrl(codes, mode = paymentMode()) {
  write(PENDING_KEY, { codes: sameSet(codes), mode, at: Date.now() });
  const url = new URL(LINKS[mode]);
  // Letters, digits, "-" and "_" only, 200 characters at most: "44109_44143_2A004".
  url.searchParams.set('client_reference_id', sameSet(codes).join('_').slice(0, 200));
  url.searchParams.set('locale', 'fr');
  return url.href;
}

/**
 * Back from Stripe (/panier/?paye=cs_…): records the pending study as paid and cleans the address.
 * Returns 'paid', 'unknown' (payment made from another browser or after clearing the data) or null.
 */
export function handleReturn() {
  const url = new URL(location.href);
  const session = url.searchParams.get('paye');
  if (!session) return null;
  url.searchParams.delete('paye');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(session)) return 'unknown';
  const pending = read(PENDING_KEY, null);
  const mode = session.startsWith('cs_test_') ? 'test' : 'live';
  if (!pending || pending.mode !== mode) return 'unknown';
  const paid = read(PAID_KEY, []).filter((s) => s.session !== session);
  paid.push({ session, mode, codes: pending.codes, at: Date.now() });
  write(PAID_KEY, paid);
  write(PENDING_KEY, null);
  return 'paid';
}
