# AGENTS.md: Chunkly Chrome extension

Public MIT repo. Read this whole file before any change: it carries the context from the private Chunkly monorepo, which you cannot see from here.

## What it does

[Chunkly](https://chunkly.online) turns English (or Spanish) text into phrase-level "chunks" (collocations, phrasal verbs, idioms, fixed expressions, sentence frames) that learners practise with spaced repetition. A chunk has a phrase, kind, CEFR level, definition, L1 translation, example sentence, cloze span and 3 distractors.

The extension: the user **selects a word or phrase on any page**, picks one of their modules and presses **Fill with AI**. The extension asks the API to fill every chunk field and saves the chunk. When the user opens Chunkly again, the chunk is already in the module.

Users:
- **Tutor** (`role = teacher`) adds to their own modules.
- **Learner** (`role = student`) adds to their personal modules. A learner without an email cannot use AI (`403 email_required`).
- `pending` and `admin` roles: not supported; tell the user to finish sign-up on the site.

## Decisions (do not re-open without the owner)

| Decision | Why |
|---|---|
| Manifest V3, TypeScript, esbuild (`build.mjs`), npm | Same toolchain style as the web app; no framework for a popup. |
| Distributed from **GitHub Releases** ("Load unpacked"), **not the Web Store** for now | Ship early without store review. |
| **Fixed extension ID** `fneppkahnlhmfpcmnppnaccllgaaogch` from the public key in `src/manifest.json` (`key`) | The API allow-lists the Origin `chrome-extension://fneppkahnlhmfpcmnppnaccllgaaogch`; a path-derived ID would differ per user and every write would get `403 origin_not_allowed`. **Never change or remove `key`.** The private key is kept by the owner outside this repo (needed only for a future Web Store upload, so the ID stays). Never commit a `.pem`. |
| **No new API, no extension token** | It rides the user's web session cookie; every quota and CSRF rule of the web app applies as is. |
| Save **right after** a successful suggestion (no review step); the result shows a link to edit the chunk on the site. Exception: a tutor confirms once before the first fill on a module that would use quota | The point is to take the routine off the user, without spending their quota silently. |
| Remember the last chosen module in `chrome.storage.local`; no special "Inbox" module | No new server entity. |
| Tutor and learner both in v1 | Only the URLs differ. |

## How it talks to the API

Contract: `contract/openapi.yaml`, a **subset** of the monorepo contract (8 operations). It is generated in the monorepo by `contracts/generate.sh` from `contracts/redocly.extension.yaml` into `contracts/extension.openapi.yaml`; copy that file here and run `npm run generate`. Never edit it or `src/generated/` by hand. If you need another operation, the owner adds it to `redocly.extension.yaml` in the monorepo first.

Hosts: prod API `https://api.chunkly.online`, web `https://chunkly.online`. Dev (`npm run build:dev`): API `http://localhost:8080`, web `http://localhost:3000`.

Auth, exactly as the API enforces it:
- Session cookie `chunkly_session` (HttpOnly, `SameSite=Lax`, `Domain=.chunkly.online`; host-only `localhost` in dev). Requests use `credentials: "include"`.
- Every non-GET needs header `X-CSRF-Token` equal to the `chunkly_csrf` cookie (JS-readable, an HMAC of the session). The service worker reads it with `chrome.cookies.get` (`src/api.ts`). On `403 csrf_failed`: call `GET /v1/me` once (it re-issues the cookie) and retry once.
- A non-GET carrying an `Origin` must match the server's allow-list. **So every API call runs in the service worker** (`src/background.ts`); popup and content scripts send it messages. A content script's fetch has the page's Origin and is refused.
- `401` means not signed in: open `${APP_URL}/login` in a new tab.

Flow:
1. `GET /v1/me` → `user.role` (`teacher` / `student`), `user.email` (null = learner cannot use AI).
2. Modules: tutor `GET /v1/modules`, learner `GET /v1/learn/personal-modules`. Both return `{ items: ModuleSummary[], nextCursor }`. Show `title`, `targetLang` (`en`/`es`, so a Spanish phrase does not land in an English module) and `status` (a tutor's `published` module is visible to learners at once: mark it).
   - **Tutor only, before the first fill on a module:** `GET /v1/modules/{moduleId}` → `aiSuggestEnabled`. When it is `false`, the first successful suggestion uses 1 AI module of the monthly quota, so show the Confirm state (DESIGN.md) first; the web app asks the same. When `true`, fill straight away. Learners are never charged this way and get no confirm.
3. Suggest: tutor `POST /v1/modules/{moduleId}/chunks/suggest`, learner `POST /v1/learn/personal-modules/{moduleId}/chunks/suggest`. Body `{ phrase, hint }`: `phrase` ≤ 120 characters; `hint` ≤ 120 characters is **the sentence around the selection** (it picks the right sense). Send an `Idempotency-Key` (a UUID per press) so a retry costs no extra attempt. 30 s server deadline. Returns `ChunkSuggestion`; nothing is saved yet.
4. Save: tutor `POST /v1/modules/{moduleId}/chunks`, learner `POST /v1/learn/personal-modules/{moduleId}/chunks`. Body = the suggestion fields as they are plus `phrase` (`CreateChunkRequest`).
5. Show "Added" and a link: tutor `${APP_URL}/modules/{moduleId}`, learner `${APP_URL}/learn/modules/{moduleId}/edit`.

UI, states and every user-facing string: [DESIGN.md](./DESIGN.md). Read it before any UI work.

Errors are RFC 9457 problem+json; branch on `code`, never on text:

| Status / code | Meaning | Show |
|---|---|---|
| 401 | not signed in | sign-in link |
| 402 `quota_exceeded` | tutor: monthly AI module quota used (the first successful suggestion on a module uses 1 unit of it); learner Free: 60 suggestions per month | upgrade link to the site |
| 403 `email_required` | learner without an email | "add an email in Chunkly" link |
| 403 `forbidden_role` | wrong role for the route | sign-up hint |
| 404 | module gone or not theirs | refresh the module list |
| 409 | a generation run is in flight on the module | "try again in a minute" |
| 422 `limit_reached` (`/`) | 50 chunks in the module, or 75 suggestion attempts | pick another module |
| 422 other | phrase too long or invalid (`errors[].field`) | field message |
| 429 | hourly window (tutor 60, learner 10 Free / 60 Plus); honour `Retry-After` | wait time |
| 503 | AI paused (kill switch or spend breaker) | "AI is busy, try later" |

## Compatibility rule

Installed copies never auto-update. The monorepo promises (ADR-057) that the 8 operations only change backward-compatibly. Here: ignore unknown response fields, give unknown enum values a fallback label, and treat every `nullable` field as possibly `null`.

## Status and next steps

Done: repo skeleton, manifest with the fixed key, `src/api.ts` (client + CSRF), a spike popup that calls `GET /v1/me` through the service worker. The monorepo lists the extension Origin in `ALLOWED_ORIGINS` (dev `api/.env.local`, prod example in `deploy/server-b/app.env.example`; the live prod env on the server must be updated by the owner before the first release).

1. **Spike (first):** build, load unpacked, sign in on the site, open the popup. It must say "Signed in as …". This proves Chrome sends the `SameSite=Lax` cookie on a service-worker fetch to a host the extension has permission for. If it shows `401` while signed in, stop and report: the plan needs an extension token (a contract change in the monorepo).
2. Context menu "Add to Chunkly" on a selection (`contextMenus`; `info.selectionText`). Get the surrounding sentence with `chrome.scripting.executeScript` on the active tab (`activeTab` + `scripting`, no `<all_urls>`). Put the sentence-extraction logic in a pure function with a Vitest test.
3. Popup or side panel: phrase (editable), module picker, Fill with AI, result state, every error row above.
4. Write path: suggest → create, `Idempotency-Key`, the CSRF retry. This also proves the Origin allow-list works for writes.
5. README screenshots, then tag `v0.1.0` (CI attaches the zip to the release).

Add a permission only in the step that uses it; the store review and users read the list.

## Commands

| Purpose | Command |
|---|---|
| Install | `npm ci` |
| Types from the contract | `npm run generate` |
| Build prod / dev | `npm run build` / `npm run build:dev` → `dist/` |
| Lint / typecheck / test | `npm run lint` · `npm run typecheck` · `npm test` |

Done = `lint`, `typecheck`, `test` and `build` pass and the flow works when loaded unpacked against the dev API.

## Rules

- No analytics, no remote code, no `eval`. The extension sends the API only the selected phrase and its sentence, only after the user presses the button. Say so in the README if this changes.
- API text is plain text: use `textContent`, never `innerHTML`.
- Never log the phrase, the sentence or personal data.
