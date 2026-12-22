# Writing Assistant (working title)

Personal Firefox and Chrome extension for writing in German and English. Double-click a word you typed to see its meaning (with a Vietnamese translation) and synonyms, or fix and rephrase the sentence in five tones. The extension talks to a small self-hosted server, which holds the API keys and calls Gemini, DeepSeek, Claude or another OpenAI-compatible model.

**Status:** project skeleton only, nothing usable yet. What works today: [docs/tien-do.md](docs/tien-do.md). Open work: [GitHub issues](https://github.com/HungNg2/writing-assistant/issues).

## Development

Needs Node 22.12 or newer.

```
npm ci
npm test                # unit tests
npm run lint
npm run typecheck
npm run build           # Firefox and Chrome extension into addon/.output/
npm run lint:firefox    # Mozilla's check, after a build
```

`shared/` holds the data types and schemas used by both sides, `server/` calls the AI models, `addon/` is the extension (built with [WXT](https://wxt.dev)).

## Documents
- [docs/tien-do.md](docs/tien-do.md): what works today and what is missing (Vietnamese)
- [docs/quy-trinh.md](docs/quy-trinh.md): how tasks are tracked, handed off and reviewed (Vietnamese)
- [docs/00-tong-quan.md](docs/00-tong-quan.md): design, decisions, roadmap and risks (Vietnamese)
- [docs/ke-hoach-mvp.md](docs/ke-hoach-mvp.md): files, interfaces and tests for each MVP task (Vietnamese)
