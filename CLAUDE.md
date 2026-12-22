# Writing Assistant (working title)

Personal browser extension (single user, the owner) for Firefox and Chrome, plus a small self-hosted server. The owner writes German and English in chats and text boxes, double-clicks a word to see its meaning, and fixes or rephrases a sentence in five tones. The server holds the API keys and calls Gemini, DeepSeek, Claude or another OpenAI-compatible model.

**Before any task**, read the task's GitHub issue, [docs/tien-do.md](docs/tien-do.md) (what works today, what is missing) and [docs/quy-trinh.md](docs/quy-trinh.md) (issue fields, handoff, review, CI). `docs/00-tong-quan.md` (Vietnamese) holds the design and wins over `docs/ke-hoach-mvp.md` (files, interfaces and tests per task) where they differ. Follow its decisions (D1–D11) unless the user changes them.

**Checks:** `npm test`, `npm run lint`, `npm run typecheck`; for changes in `addon/`, also `npm run build` and `npm run lint:firefox`. Run them locally before every push; automatic CI is off by default.

## Rules that must not break
- No network call before the user clicks. Never switch to another AI on our own.
- Read only the text box in use. Never read other people's messages or send the page address.
- Never dispatch key events or submit a form: the extension must not be able to send a message.
- Never log text the user wrote, on the server or in the extension.
- Model names live in configuration, not in code.
- Do not copy code from the current LanguageTool extension (All Rights Reserved) and do not call its private servers.

## Tracking
- Task state lives only on GitHub issues. Docs describe the app and the design, and link to the issue list. Do not tick the boxes in `docs/ke-hoach-mvp.md`.
- Work found along the way (a missing Firefox check, a known limitation, a postponed fix) becomes an issue before the PR is opened.
- A PR that changes what the app can do updates `docs/tien-do.md` in the same PR.
- Language: issues, `docs/` and the extension's interface in Vietnamese; code, commits and PR text in English.

## Where work runs
- **Cloud sessions (Linux container):** code and tests, with Chromium through Playwright. Firefox is not preinstalled; `docs/quy-trinh.md` says how to get it and run the Firefox test. There is no logged-in WhatsApp, Messenger or Gmail. Do not claim anything about those from a cloud session; say it needs a check in the owner's browser.
- **The owner's computers:** Firefox, logged-in sites, installing the extension, Google Cloud.
- Each cloud task works on its own branch and reports back.

## Git
- Commit: allowed without asking, once a change is done and verified. Use clear commit messages.
- Push: NEVER push without explicit permission from the user in the current conversation. Before pushing, say which branch, remote and commits, then wait for a yes. One permission covers one push only.
- Exception for cloud task sessions: a cloud session may push its OWN branch (`feat/*`, or the `claude/*` branch it was assigned) to `origin` and open a pull request into `main` without asking, once its checks pass. It must never push to `main` or to another session's branch, and must never merge a pull request.
- Never merge another branch into `main` without the user's explicit OK.

## Secrets
- NEVER read, open, print, cat, grep, copy or upload files that hold secrets: `.env`, `.env.*` (except `.env.example`), `*.key`, `*.pem`, `*.pfx`, `*.p12`, SSH keys, `credentials*`, `secrets*`, token files, `.npmrc` with tokens, `.git-credentials`, gh login files, and anything similar.
- Do not print environment variables that may hold secrets.
- If a task needs a secret (for example an AI provider's API key), ask the user; they set it up themselves. Never write secret values into code, config, logs, fixtures, commits or chat.
- Sentences in committed test data are invented. The owner's real sentences go to `server/eval/private/`, which git ignores.
- Do not name modules `secrets*` or `credentials*` (deny rules block reading them).
