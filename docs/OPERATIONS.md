# Fournyl — operations

Everything runs on GitHub (Pages + Actions). Emails go through Resend from `fournyl-reports@yoanngrange.com`,
like the other sites (simplekatorza, vraieforet, yoanngrange.com).

## What runs when

| Workflow | When | What | Emails |
|---|---|---|---|
| `deploy.yml` | push to `main`, the 3rd and the 8th of each month 05:00 UTC, by hand | downloads sources, builds data, tests, assembles and deploys the site | on failure only |
| `monitor.yml` | daily ~08:17 Paris | home, département, commune, Infos légales, sources, `sw.js` answer; data younger than 40 days; 96 départements | on problems only |
| `weekly-traffic-recap.yml` | Monday 08:00 Paris | Cloudflare Web Analytics: page views, week over week, top pages, plus data build date and source publication dates | every week |

The 8th-of-the-month run exists because Insee published the November 2026 Sirene stock on the 5th: the run of
the 3rd failed ("No resource matching … on data.gouv.fr"). A failed build never breaks the site: Pages keeps
serving the previous deploy.

The public page `/aide/#sources` shows the last build, the next one, and each source's vintage,
publication and download dates (from `data/meta.json`). It warns visitors when the data is older than 40 days.

## Settings (GitHub > fournyl > Settings > Secrets and variables > Actions)

| Name | Kind | Value | Used by |
|---|---|---|---|
| `RESEND_API_KEY` | secret | same Resend key as the other sites | all three workflows |
| `CF_API_TOKEN` | secret | Cloudflare API token with *Account Analytics: Read* (same as the other sites) | weekly recap |
| `CF_BEACON_TOKEN` | variable | beacon token of the fournyl.com site in Cloudflare Web Analytics | deploy (analytics tag) |
| `CF_SITE_TAG` | variable | site tag of the same site (in the URL of its Web Analytics page) | weekly recap |
| `SITE_URL` | variable | `https://fournyl.com/` once the domain works (default: the github.io address) | monitor, recap |

Without them everything still works: no analytics tag, no recap (a warning in the run), monitor prints only.

From a terminal: `gh secret set RESEND_API_KEY`, `gh variable set CF_SITE_TAG --body …`.

## Custom domain fournyl.com

1. DNS at OVH: paste `docs/dns/fournyl.com.zone` (instructions inside). Optional but recommended: verify the
   domain in your GitHub account settings (TXT record, see the zone file).
2. Wait until `dig +short fournyl.com` returns the four `185.199.10x.153` addresses.
3. Merge the "domaine fournyl.com" PR: it sets `SITE_URL` in `pipeline/config.py` (canonical URLs, sitemap,
   404 page) and adds `public/CNAME`.
4. GitHub > fournyl > Settings > Pages > Custom domain: `fournyl.com`, then tick *Enforce HTTPS* once the
   certificate is issued (a few minutes to an hour). Set the `SITE_URL` variable to `https://fournyl.com/`.
5. `https://yoanngrange.github.io/fournyl/…` then redirects to `https://fournyl.com/…` (old links keep working).

## Cloudflare Web Analytics

Cloudflare dashboard > Analytics & Logs > Web Analytics > Add a site > `fournyl.com` > copy the JS snippet's
`token` into the `CF_BEACON_TOKEN` variable, and the site tag into `CF_SITE_TAG`. DNS stays at OVH: the beacon
is a script, no proxy needed. Cookieless, so no consent banner (see Infos légales > Confidentialité).

## When something breaks

- **Build failed email:** open the run link. A source renamed or late on data.gouv.fr → adjust its
  `title_startswith` in `pipeline/config.py`, or wait for the retry on the 8th. A data test failed → read the
  assertion; never deploy around it.
- **Monitor email, pages 404:** check the last `deploy.yml` run and Settings > Pages.
- **Monitor email, data stale:** both monthly runs failed; run `deploy.yml` by hand after fixing.

## Search engines (SEO)

Built by `pipeline/pages.py` on every deploy:
- Titles and descriptions per page type (strings `seo.*` in `src/i18n/fr.js`): home, département
  ("Étude de marché – Création ou reprise de boulangerie – {dep} ({code})"), commune ("Créer une boulangerie
  à {name} ({postcode}) – Reprendre une boulangerie – Étude de marché", with the default score in the description).
- Canonical URLs, Open Graph / Twitter tags with `img/og.png` (1200 × 630), JSON-LD (WebSite + Organization on
  the home page, BreadcrumbList on département and commune pages).
- Crawlable links: the map sidebar lists every département (home) or every commune (département page).
- `sitemap.xml`: a sitemap index pointing to `sitemap-pages.xml` (home, help, départements, communes) and
  `sitemap-boulangeries-N.xml` (40,000 bakery pages per file); `lastmod` = data build date. Submit `sitemap.xml`
  alone. `robots.txt`, `llms.txt` (summary for AI assistants: commune and bakery pages, sources).
  "Ma sélection" is `noindex`.

One-time, by Yoann (needs his Google / Microsoft accounts):
1. Google Search Console > Add property > Domain `fournyl.com`: add the `google-site-verification` TXT record
   at OVH, then Sitemaps > submit `https://fournyl.com/sitemap.xml`.
2. Bing Webmaster Tools > Import from Google Search Console (also feeds DuckDuckGo, Ecosia, Qwant).

## Site size (GitHub Pages: 1 GB)
`scripts/build_site.sh` prints the size of `_site/`, warns above 900 MB and fails above 1 GB. In Nov 2026 the site
is about 0.75 GB (35k commune pages, ~42k bakery pages, their data). Full static rendering of every page (no
JavaScript) would exceed 2 GB: postponed until the site pays for a host without that limit (Yoann, Nov 19, 2026).
Pages carry a static summary (key figures, links) for search engines instead.

## IndexNow (Bing and others)
After each deploy, `scripts/indexnow.py` submits every URL of the live sitemaps to IndexNow (Bing, Yandex, Seznam,
Naver), 10,000 per request. The key is `INDEXNOW_KEY` in `pipeline/config.py`, served at `/<key>.txt` from `public/`.
A failure is printed and never fails the deploy. Google does not use IndexNow (it reads `sitemap.xml`).

## Payment (Stripe Payment Link, Dec 2026)
The market study of the basket (1 to 5 communes) costs 1 €. There is no server: a Stripe **Payment Link** takes the
payment and sends the invoice, then brings the buyer back to `/panier/?paye={CHECKOUT_SESSION_ID}`, where
`src/lib/payment.js` unlocks the export in that browser. The site cannot check the payment (that needs a server):
accepted, since the study only gathers figures the commune pages show for free (Yoann, Dec 14, 2026).

Stripe account: **Vraie Forêt** (the association, same account as basic-map). Set up once per mode, test first:
1. Stripe Dashboard (test mode) > Product catalogue > Add product "Étude de marché Fournyl (1 à 5 communes)",
   one-off price **1,00 €**.
2. Payment Links > New: that product, quantity fixed at 1, no promotion codes.
   - Options: **Create an invoice PDF** (post-purchase invoice) with the footer
     "TVA non applicable, art. 261-7-1° b du CGI." and Vraie Forêt's address; collect the customer's name and
     billing address; allow business customers to add a tax ID; optional custom text field "SIRET (achat
     professionnel)".
   - After payment: **Don't show confirmation page** > redirect to
     `https://fournyl.com/panier/?paye={CHECKOUT_SESSION_ID}`.
3. Paste the link (`https://buy.stripe.com/test_…`) into `LINKS.test` in `src/lib/payment.js`.
4. Settings > Emails: send invoices and receipts for successful payments (live mode only: Stripe sends no email
   in test mode).

Modes (`PAYMENT_MODE` in `src/lib/payment.js`): `off` (free during the launch, the default online), `test`, `live`.
To try the test flow on the real site without opening it to anyone: open `https://fournyl.com/panier/?paiement=test`
(kept in that browser; `?paiement=off` goes back), pay with the test card 4242 4242 4242 4242. Going live: the
same steps in live mode, `LINKS.live`, then `PAYMENT_MODE = 'live'`.

The communes of each study reach Stripe as the payment's client reference (`44109_44143`, Payment details >
Checkout summary). A buyer who paid from another browser, or who cleared the site data, writes to the contact
address: unlock by hand (`?paiement=` is not enough; send the PDF) or refund from the Dashboard.
