# StudySprint AI

**Live app:** [https://studysprintai-six.vercel.app/](https://studysprintai-six.vercel.app/) (no login)

**Demo video:** [https://youtu.be/MPRlODRll_Y](https://youtu.be/MPRlODRll_Y)

![StudySprint AI workspace](docs/images/workspace.png)

StudySprint AI is a study tracker for students. You log what you studied, how long, and how confident you felt. The app shows your last 7 days, a weekly goal, alerts, an exam countdown, an effort and confidence chart, and a focus timer. It runs in the browser and keeps data in localStorage, with no login and no database. It also has a Coach screen (study plan, week rebalancer and a short question box) that works without an AI key.

## Stack

Next.js (App Router), TypeScript (strict), Tailwind CSS, Radix UI primitives, Recharts, framer-motion, Zod, Vitest, Playwright.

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

No environment variables are needed. The AI coach reads the optional variables listed in `.env.example` (see "AI coach" below).

## Tools and AI disclosure

This app is built with AI assistance. AI tools used:

- Claude models (Anthropic) and Grok (xAI), run through Kiro and Kiro Crew agents, wrote, tested and reviewed the code.
- UI UX Pro Max (`uipro-cli` 2.2.3), an AI design checklist, guided the visual design pass. It is a development aid only. It is not part of this repository and not part of the app.

A human owner makes the decisions and reviews the work. The browser never calls an AI service. The Coach screen sends a short summary of your study data (never your individual sessions) to this app's own server route /api/coach; only that server can pass it on to Gemini, and only when a key is set there.

Fonts: Plus Jakarta Sans (UI and headings) and JetBrains Mono (numbers and timers), both under the SIL Open Font License. The variable font files come from the Fontsource packages (`@fontsource-variable/plus-jakarta-sans`, `@fontsource-variable/jetbrains-mono`, 5.3.1) and are bundled in `app/fonts` with their licences, so they are not npm dependencies and nothing is loaded from the network. The accent colour is cobalt.

Libraries installed: next, react, react-dom, zod, recharts, framer-motion 15.0.3 (motion), canvas-confetti 1.9.4 (goal celebrations, loaded on first use), lucide-react, @radix-ui/react-dialog, @radix-ui/react-select, @radix-ui/react-toast, clsx, tailwind-merge. Dev: typescript, tailwindcss, @tailwindcss/turbopack, eslint, eslint-config-next, vitest, @vitejs/plugin-react, jsdom, @testing-library/react, @testing-library/jest-dom, @testing-library/user-event, @playwright/test, @axe-core/playwright (accessibility checks in the browser tests), @types/node, @types/react, @types/react-dom.

Planning documents: `SPEC.md`, `docs/PRD.md`, `docs/TRD.md`, `docs/UI_UX.md`, `docs/CONFLICT_LOG.md`.

## AI coach

The route `POST /api/coach` (`app/api/coach/route.ts`) builds a 7-day study plan, rebalances a week when you fell behind, and answers short coach questions. The browser sends only a small summary of your study data (`buildContextDigest`), never the full saved state. The route keeps nothing and logs nothing.

- **It works without a key.** With no key, or when the model is busy, slow or answers badly, the app returns local guidance made from your own data (neglected subjects first, then the weakest subject, within your remaining weekly minutes). The answer is marked `source: "local"`. A model answer is marked `source: "ai"`.
- **Where the key goes.** Set `GEMINI_API_KEY` only in Vercel Environment Variables (Project, Settings, Environment Variables), or in a git-ignored `.env.local` for local runs. Never commit it. Never use a `NEXT_PUBLIC_` name.
- **The model call happens on the server.** Only the route handler reads the key and calls the Gemini API, so the key never reaches the browser. Model ids come from `GEMINI_PLAN_MODEL` and `GEMINI_COACH_MODEL` (defaults in `.env.example`).
- Video suggestions are search queries only. The app never stores or shows a model-made video link.
- **Limits.** The route refuses a request body over 16 KB, allows 20 requests a minute per address, and makes at most `COACH_DAILY_MODEL_CALLS` model calls a day per server instance (default 400; past that it returns local guidance). It also refuses browser requests that come from another site. That filter is not a lock: a script can fake the headers, so the other limits matter. A refusal never shows an error to the student; the app uses local guidance.
- **The key lives only in Vercel settings.** It is not in the code, the repository or the browser.
- **Recommended for a public link.** Add a Vercel Firewall rate-limit rule on `/api/coach` (it gives a global per-address limit that the per-instance limits cannot), and set a budget alert in Google AI Studio.
- **The Coach screen** (components/coach) has three parts: "This week's plan", "I fell behind" (a revised plan shown next to your saved plan) and "Ask the coach" (500 characters at most, up to 3 next steps). Every result is labelled "Gemini" or "Offline guidance". Nothing changes your study data. "Use this plan" saves the plan only in its own browser key studysprint_plan_v1, and "Clear plan" removes it. A "What the coach sees" note lists what is sent.

## Status

Phases 1 and 2 (the core without AI) are built:

- Log, edit and delete study sessions (subject, topic, minutes, date, confidence from 1 to 5). Delete has an 8-second Undo.
- History with filters (subject, date range, search), sample data you can load and remove, and Clear all data.
- Workspace: last 7 days total, weakest subject, time per subject chart, weekly goal, exam countdown, and alerts built from your own data (no study for 3 or more days, weekly goal gap, low confidence).
- Analytics: effort and confidence matrix, insight cards, trajectory and freshness per subject.
- Focus timer (25, 45, 60 minutes or a custom length) that offers to log the finished session.
- Chapters per subject (add them in New session; progress rises when you log against a chapter), a daily goal, and a short celebration when a goal is reached. Sample data includes sample chapters, and Remove sample data removes them.
- Light and dark themes, keyboard use, and phone layouts.
- Clear all data removes every key the app owns (sessions and recovery copy, timer, saved coach plan, daily goal, celebration markers, chart mode). It keeps the speaker setting, which belongs to the device.

The Coach screen (plan, rebalance, ask) is built and gives local guidance without a key. Not built yet: live voice and the Feynman audit.
