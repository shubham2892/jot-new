# Jot (jot-new)

A local-first note-taking app with instant write, WYSIWYG Markdown editing, and optional cloud sync for paid users.

Built with React, TypeScript, Vite, TipTap, Dexie.js (IndexedDB), Supabase, Tailwind CSS, and Stripe.

## Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [pnpm](https://pnpm.io/) v8+

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/shubham2892/jot-new.git
cd jot-new
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Set up environment variables

Copy the example env file and fill in your credentials:

```bash
cp .env.example .env
```

Edit `.env` with your values:

| Variable | Description |
|---|---|
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase anon/public key |
| `VITE_STRIPE_PUBLISHABLE_KEY` | Stripe publishable key (for payments) |
| `STRIPE_SECRET_KEY` | Stripe secret key (used by Edge Functions) |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret |
| `VITE_MIXPANEL_TOKEN` | Mixpanel project token (analytics) |
| `VITE_SENTRY_DSN` | Sentry DSN (error tracking) |

> **Note:** The app works fully offline without any environment variables configured. Supabase, Stripe, Mixpanel, and Sentry are only needed for cloud sync, payments, analytics, and error tracking respectively.

### 4. Start the dev server

```bash
pnpm dev
```

The app will be available at [http://localhost:5173](http://localhost:5173).

## Available Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Start the development server with HMR |
| `pnpm build` | Type-check and build for production |
| `pnpm preview` | Preview the production build locally |
| `pnpm test` | Run tests in watch mode |
| `pnpm test:run` | Run tests once |
| `pnpm lint` | Lint the codebase with ESLint |
| `npm run deploy` | Build and deploy to staging |
| `npm run deploy -- --production` | Build and deploy to production |
| `npm run promote` | Merge staging into main and deploy to production |

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Cmd+K` / `Ctrl+K` | Open Command Palette (search notes, run actions) |

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite
- **Editor:** TipTap (WYSIWYG Markdown)
- **Local DB:** Dexie.js (IndexedDB)
- **Styling:** Tailwind CSS v4, dark/light theme
- **Backend:** Supabase (Auth, PostgreSQL, Edge Functions, Realtime)
- **Payments:** Stripe Checkout
- **Analytics:** Mixpanel
- **Error Tracking:** Sentry
- **PWA:** vite-plugin-pwa for offline support

## Project Structure

```
src/
  components/    # React components (Editor, Toolbar, CommandPalette, etc.)
  hooks/         # Custom hooks (useNotes, useAuth, useSync, useTheme)
  db/            # Dexie database schema and sync logic
  lib/           # Supabase client, Stripe helpers
  __tests__/     # Unit tests (Vitest)
supabase/
  functions/     # Supabase Edge Functions (Stripe checkout, webhooks)
```

## Environments

The app has two environments: **staging** and **production**.

| Environment | Supabase Project | Firebase Site | URL |
|---|---|---|---|
| Staging | `yellow-pad-staging` | `jot-app-staging` | https://jot-app-staging.web.app |
| Production | `yellow-pad` | `jot-app-f0a2f` | https://jot-app-f0a2f.web.app |

### Development Workflow

Always push to `staging` first. Once verified, promote to production.

```
feature branch → staging → main (production)
```

1. Create feature branches off `staging`
2. Merge PRs into `staging` — CI auto-deploys to staging environment
3. Test on https://jot-app-staging.web.app
4. When ready, run `npm run promote` to merge staging into main and deploy to production

### Deploy Commands

```bash
npm run deploy                  # build with .env.staging, deploy to staging
npm run deploy -- --production  # build with .env.production, deploy to production
npm run promote                 # merge staging → main, push, deploy to production
```

### CI/CD (automatic)

- Push to `staging` branch → deploys Supabase migrations/functions + frontend to staging
- Push to `main` branch → deploys frontend to production

### Environment Files

| File | Used by | Purpose |
|---|---|---|
| `.env` | `pnpm dev` | Local development |
| `.env.staging` | `npm run deploy` | Staging builds (Vite `--mode staging`) |
| `.env.production` | `npm run deploy -- --production` | Production builds (Vite `--mode production`) |

## License

MIT. See [LICENSE](LICENSE).
