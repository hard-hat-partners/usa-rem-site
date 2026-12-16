# usa-rem.com

This repo is the source of truth for usa-rem.com. Netlify project `hard-hat-partners` deploys every push to `main`.

## Rules

- Edit here. Never re-export from Claude Design and drop it on Netlify. The Design project is retired, and an export would overwrite the self-hosted fonts and React, compressed media, and every later fix.
- One change per commit, with a clear message.
- Nothing loads from a third-party host before a visitor clicks. Fonts live in `assets/fonts`, React in `assets/vendor`.
- Portfolio cards link to live client domains, never to a netlify.app preview. Card images are self-hosted screenshots, never iframes of client sites.
- After a push, check the live page: images load, links work, contact form present.

## History

- 2026-11-10: baseline commit, taken from the live Netlify deploy of 2026-11-05 (6aecf936).
- 2026-11-10: Jomar moved to the live portfolio; card screenshot recaptured from jomarinc.com.
- 2026-11-12: seven trade and location pages live (/specialty-contractors, /engineers, /general-contractors, /dallas-fort-worth, /houston, /austin-san-antonio, /colorado), built from the approved canvas with live-site header, footer, and section treatments. New pages are plain static HTML; one Netlify form "project" with a hidden "page" field. Footer "Our work" column on every page. PR #1.
- 2026-11-17: AI Integration section added to the Systems page (#ai-integration) with tool names as text only plus a trademark line, no logos. Project management card names Procore, Buildertrend, and JobTread. Systems title and description updated. Home Systems card and llms.txt mention AI integration.
- 2026-11-19: Suppliers page (/suppliers) and Viterra Stone case study (/work/viterra-stone) added. Systems page FAQ (#faq) with FAQPage schema. Home: phones show six client cards plus a "See all our websites" button, and the four "Who we serve" cards link to their pages. Suppliers added to nav and footer sitewide.
- 2026-12-02: Social post forms added at /share?c=<client> (noindex, access code). Function netlify/functions/social.mjs at /api/social forwards to the Apps Script in netlify/apps-script/Code.gs, which saves to Drive and logs to a sheet. Needs SOCIAL_SCRIPT_URL and SOCIAL_SCRIPT_KEY in Netlify before it works on production.
- 2026-12-16: Website additions page added at /additions?c=<client> (noindex, same access codes and /api/social as /share). Three buttons: New project, Featured project, Other update. Submissions save to the client's Drive folder under Website and log to the same sheet. No script change needed.
