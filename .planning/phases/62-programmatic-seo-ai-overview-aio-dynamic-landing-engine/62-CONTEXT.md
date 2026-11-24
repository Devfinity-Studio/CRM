# Phase 62 Context: Programmatic SEO, AI Overview (AIO) & Dynamic Landing Engine

## Phase Goal
Design and build a Programmatic SEO, AI Overview (AIO), and Dynamic Landing Page Engine driven directly by the feature registry (`src/lib/features/registry.ts`) and remote content configuration. This eliminates manual landing-page maintenance while maximizing organic search reach and LLM/Google AI Overview discoverability.

## Stack & Conventions
- Framework: Next.js 15 (App Router with ISR, `generateStaticParams`, `revalidate`)
- Language: TypeScript with strict typing
- Styling: Tailwind CSS (supporting system-synchronized light/dark glassmorphic themes)
- Feature Flags: `@configcat/sdk/node` (ensuring disabled features do not generate programmatic routes or appear in sitemaps)
- Database & Models: Drizzle ORM on PostgreSQL (tenant creation stores signup attribution)
- Package Manager: `pnpm` (never use npm)
- Constraint: Author research, validation strategy, and execution plans without modifying application code yet.

## Core Requirements & Pillars

### 1. Feature-Driven Programmatic Landing Pages (`/solutions/[feature]/[vertical]`)
- Map every active feature in `src/lib/features/registry.ts` (`deals`, `clients`, `invoicing`, `quotes`, `inventory`, `subscriptions`, `automations`, `marketing`) crossed with key industry verticals (e.g., `tech-agencies`, `consultancies`, `saas-startups`, `freelance-studios`, `b2b-services`).
- Use Next.js 15 App Router `generateStaticParams` + ISR `revalidate = 3600`.
- Honor ConfigCat feature flags: any feature disabled globally or in the registry is omitted from static paths and returns 404.

### 2. Advanced JSON-LD Structured Data & AIO Optimization
- Centralized type-safe JSON-LD generator (`src/lib/seo/json-ld.ts`) producing schema.org `@graph` structures:
  - `SoftwareApplication`: Application details, features, operating system, pricing model, Devfinity platform branding.
  - `Organization`: Platform publisher identity, support email, social profiles.
  - `FAQPage`: Structured Q&A pairs answering specific buyer questions.
  - `HowTo`: Step-by-step workflow for configuring and using the feature in that vertical.
  - `BreadcrumbList`: Navigation hierarchy from `/` &rarr; `/solutions` &rarr; `/solutions/[feature]` &rarr; `[vertical]`.
- Semantic HTML tailored for Google AI Overviews: `<article>`, clear `H1`-`H3` hierarchy, bulleted definition blocks, comparison matrices vs spreadsheets/legacy tools.

### 3. Dynamic `sitemap.ts`, `robots.ts` & Edge Open Graph Cards
- `src/app/sitemap.ts`: Dynamic sitemap output listing all active programmatic routes, home, login, and registration. Automatically prunes disabled feature routes. Excludes private tenant app paths (`/dashboard`, `/admin`, `/api`).
- `src/app/robots.ts`: Allows modern search engines and AI web crawlers (Googlebot, Bingbot, GPTBot, ClaudeBot, PerplexityBot) on public marketing and solution pages; strictly disallows authenticated routes.
- Route-level `generateMetadata`: Canonical URLs, dynamic titles, meta descriptions, Twitter cards.
- Edge-rendered `src/app/solutions/[feature]/[vertical]/opengraph-image.tsx`: Dynamic branded social preview card using `next/og`.

### 4. Self-Serve Conversion Funnel Hook
- Landing page CTAs point to `/register?source=seo&feature=${featureKey}&vertical=${verticalSlug}`.
- Signup attribution captured during tenant onboarding to attribute conversions by landing page route.
