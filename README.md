# StudySprint AI

StudySprint AI is a study tracker for students. You log what you studied, how long, and how confident you felt. The app shows your last 7 days, a weekly goal, alerts, an exam countdown, an effort and confidence chart, and a focus timer. It runs in the browser and keeps data in localStorage, with no login and no database. It has no AI features yet.

## Stack

Next.js (App Router), TypeScript (strict), Tailwind CSS, Radix UI primitives, Recharts, Zod, Vitest, Playwright.

## How to run

```
npm install
npm run dev         # local dev server
npm test            # unit and component tests (vitest)
npm run typecheck   # tsc --noEmit
npm run lint
npm run build       # production build
npm run test:e2e    # browser tests (Playwright, uses the installed Google Chrome)
```

`npm run test:e2e` builds the app and serves it on 127.0.0.1:3100. To use a server you already run, set `E2E_BASE_URL`, for example `E2E_BASE_URL=http://127.0.0.1:3417 npm run test:e2e`.

No environment variables are needed. `.env.example` lists the names the optional AI layer would use in a later phase; nothing reads them today.

## Tools and AI disclosure

This app is built with AI assistance. AI tools used:

- Claude models (Anthropic) and Grok (xAI), run through Kiro and Kiro Crew agents, wrote, tested and reviewed the code.
- UI UX Pro Max (`uipro-cli` 2.2.3), an AI design checklist, guided the visual design pass. It is a development aid only. It is not part of this repository and not part of the app.

A human owner makes the decisions and reviews the work. The app itself calls no AI service and sends no data anywhere: no AI SDK is installed and the app code makes no network requests.

Fonts: Inter (SIL Open Font License), bundled in `app/fonts`; nothing is loaded from the network.

Libraries installed: next, react, react-dom, zod, recharts, lucide-react, @radix-ui/react-dialog, @radix-ui/react-select, @radix-ui/react-toast, clsx, tailwind-merge. Dev: typescript, tailwindcss, @tailwindcss/turbopack, eslint, eslint-config-next, vitest, @vitejs/plugin-react, jsdom, @testing-library/react, @testing-library/jest-dom, @testing-library/user-event, @playwright/test, @axe-core/playwright (accessibility checks in the browser tests), @types/node, @types/react, @types/react-dom.

Planning documents: `SPEC.md`, `docs/PRD.md`, `docs/TRD.md`, `docs/UI_UX.md`, `docs/CONFLICT_LOG.md`.

## Status

Phases 1 and 2 (the core without AI) are built:

- Log, edit and delete study sessions (subject, topic, minutes, date, confidence from 1 to 5). Delete has an 8-second Undo.
- History with filters (subject, date range, search), sample data you can load and remove, and Clear all data.
- Workspace: last 7 days total, weakest subject, time per subject chart, weekly goal, exam countdown, and alerts built from your own data (no study for 3 or more days, weekly goal gap, low confidence).
- Analytics: effort and confidence matrix, insight cards, trajectory and freshness per subject.
- Focus timer (25, 45, 60 minutes or a custom length) that offers to log the finished session.
- Light and dark themes, keyboard use, and phone layouts.

Not built yet: the AI layer (study plans, week rebalancer, coach, voice). It is planned for Phase 3 and needs a Gemini key and a deployment account.
