# Project memory

## Product intent & audience

- « Encore · L'atelier » : web app for clothing customization.
- Users configure/personalize garments through a guided interface.
- Bilingual interface (French primary, English translations in `src/i18n/en.js`).

## Brand personality & voice

- Editorial, atelier feel — restrained, crafted, elegant.
- French UI with vouvoiement (formal « vous ») for all user-facing text.
- Every new French string must have a corresponding entry in `src/i18n/en.js`.

## Visual design & UX direction

- Aesthetic: blank-page editorial — white background, black ink.
- Typography: Garamond / Bodoni families.
- No framework-based UI; components are hand-built native JS modules.

## Decisions, constraints & rationale

- Front-end: native JS (ES modules) + Vite only. Never convert to React or any framework; never rewrite existing modules. Modify only what is necessary.
- Architecture governed by `docs/ARCHITECTURE.md`; follow it for all structural changes.
- Backend already implemented: Supabase migrations (`supabase/migrations/001_init.sql`) and Edge Function (`supabase/functions/openai/index.ts`). Do not change schema without reason.
- All data access routes through `src/services/backend.js`; no direct DB access from other front-end code.
- OpenAI API key stays server-side (Edge Function); never sent to browser.
- Documentation to read before changes: `README.md`, `docs/ARCHITECTURE.md`, `docs/BACKEND.md`.

## Open questions & assumptions

- Specific customization features and garment categories not yet detailed.
- i18n implementation details (structure of `src/i18n/`) to confirm when touching UI strings.
- Testing strategy / tooling unknown; assume manual verification unless stated.