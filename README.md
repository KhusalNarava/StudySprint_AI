# StudySprint AI

StudySprint AI is a study tracker for students. It will let you log study sessions, rate your confidence per subject, and see weekly progress and alerts. The core runs in the browser and keeps data in localStorage, with no login and no database.

## Intended stack

Next.js (App Router), TypeScript (strict), Tailwind CSS, Radix UI primitives, Recharts, Zod, Vitest. An optional AI layer comes in a later phase.

## How to run

```
npm install
npm run dev         # local dev server
npm test            # unit tests (vitest)
npm run typecheck   # tsc --noEmit
npm run lint
npm run build       # production build
```

Copy `.env.example` to `.env.local` only when the AI layer is added. It is not needed yet.

## Tools and AI disclosure

This app is built with AI assistance: Claude models, run through Kiro Crew agents. A human owner makes the decisions and reviews the work.

Libraries installed: next, react, react-dom, zod, recharts, lucide-react, @radix-ui/react-dialog, @radix-ui/react-tabs, @radix-ui/react-select, @radix-ui/react-toast, clsx, tailwind-merge. Dev: typescript, tailwindcss, @tailwindcss/turbopack, eslint, eslint-config-next, vitest, @vitejs/plugin-react, jsdom, @testing-library/react, @testing-library/jest-dom, @testing-library/user-event, @types/node, @types/react, @types/react-dom. No AI SDK is installed.

Planning documents: `SPEC.md`, `docs/PRD.md`, `docs/TRD.md`, `docs/UI_UX.md`, `docs/CONFLICT_LOG.md`.

## Status

Phase 0 scaffold only. No study features exist yet.
