# Phase 62: Programmatic SEO, AI Overview (AIO) & Dynamic Landing Engine — Research

## 1. Programmatic SEO Architecture in Next.js 15 App Router

### Dynamic Route Multiplication: `[feature]/[vertical]`
Programmatic SEO multiplies registered software features with target buyer industries to produce high-intent, targeted landing pages without duplicating component code:
- **Features (`N`)**: 8 core commercial features from `FEATURE_REGISTRY` (`deals`, `clients`, `invoicing`, `quotes`, `inventory`, `subscriptions`, `automations`, `marketing`).
- **Verticals (`M`)**: 5 high-converting B2B industry verticals:
  1. `tech-agencies`: Software development shops, digital agencies, and IT staffing.
  2. `consultancies`: Management, financial, and strategic consulting firms.
  3. `saas-startups`: Early-stage and growth B2B software companies.
  4. `freelance-studios`: Creative agencies, design collectives, and independent specialists.
  5. `b2b-services`: Professional services, commercial maintenance, and corporate contractors.
- **Scale**: $8 \times 5 = 40$ programmatic landing pages generated statically via `generateStaticParams()`.

### Incremental Static Regeneration (ISR) & ConfigCat Gating
```typescript
export const revalidate = 3600; // Revalidate at most once per hour

export async function generateStaticParams() {
  const activeFeatures = getAllFeatures().filter((f) => f.defaultEnabled);
  const verticals = getAllVerticals();
  
  return activeFeatures.flatMap((feat) =>
    verticals.map((vert) => ({
      feature: feat.key,
      vertical: vert.slug,
    }))
  );
}
```
If a feature is disabled via ConfigCat remote flag (`feature_<key>_enabled: false`), the page calls `notFound()` during rendering and excludes the path from `sitemap.ts`.

---

## 2. Google AI Overview (AIO) & LLM Citation Optimization

Generative AI search engines (Google Search Generative Experience / AI Overviews, Perplexity, Claude, ChatGPT) extract answers from web pages based on four key signals:
1. **Direct Answer Paragraphs (Definition Blocks)**:
   - A single, unambiguous 40–60 word paragraph right below the H1 explaining *what* the solution is and *who* it is for.
2. **Comparison Tables**:
   - Structured comparison matrices contrasting DevCRM's feature for that vertical against spreadsheets and legacy monolithic CRMs.
3. **Structured Q&A (`FAQPage`)**:
   - 3 to 5 realistic questions (pricing, implementation time, compliance, data migration) with concise, factual answers.
4. **Step-by-Step Workflow (`HowTo`)**:
   - 3 to 4 sequential steps explaining how a business in that vertical uses the feature to achieve an outcome.

---

## 3. Schema.org JSON-LD Specification (`@graph`)

All programmatic solution pages will inject a type-safe JSON-LD script containing a linked `@graph`:

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://devcrm.io/#organization",
      "name": "DevCRM",
      "url": "https://devcrm.io",
      "logo": "https://devcrm.io/devfinity.png",
      "sameAs": ["https://github.com", "https://twitter.com"]
    },
    {
      "@type": "SoftwareApplication",
      "@id": "https://devcrm.io/#software",
      "name": "DevCRM Platform",
      "applicationCategory": "BusinessApplication",
      "operatingSystem": "Web browser, Cloud-hosted",
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD"
      }
    },
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://devcrm.io" },
        { "@type": "ListItem", "position": 2, "name": "Solutions", "item": "https://devcrm.io/solutions" },
        { "@type": "ListItem", "position": 3, "name": "Invoicing for Tech Agencies", "item": "https://devcrm.io/solutions/invoicing/tech-agencies" }
      ]
    },
    {
      "@type": "FAQPage",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "How does automated invoicing work for tech agencies?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "DevCRM tracks deal milestones, converts approved quotes directly into GST-compliant itemized PDF invoices, and tracks payment receipts."
          }
        }
      ]
    }
  ]
}
```

---

## 4. Crawl Optimization: `sitemap.ts` and `robots.ts`

### `src/app/robots.ts`
```typescript
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/solutions/", "/login", "/register"],
        disallow: ["/dashboard/", "/admin/", "/superadmin/", "/api/", "/c/"],
      },
      {
        userAgent: ["GPTBot", "ClaudeBot", "PerplexityBot"],
        allow: ["/", "/solutions/"],
        disallow: ["/dashboard/", "/admin/", "/api/"],
      },
    ],
    sitemap: "https://devcrm.io/sitemap.xml",
  };
}
```

### `src/app/sitemap.ts`
- Generates canonical URLs with `lastModified` and `changeFrequency`.
- Dynamically iterates over active features $\times$ verticals.

---

## 5. Dynamic Edge Open Graph Images (`next/og`)

`src/app/solutions/[feature]/[vertical]/opengraph-image.tsx`:
- Runtime: `edge`.
- Size: $1200 \times 630$ px.
- Displays:
  - DevCRM Logo & Wordmark
  - Feature Name (e.g. "Automated Kanban Pipelines")
  - Targeted Vertical Badge (e.g. "Tailored for Tech Agencies")
  - High-contrast glassmorphic backdrop respecting brand theme.

---

## 6. Conversion Funnel Attribution Hook

CTAs on `/solutions/[feature]/[vertical]` link to:
```
/register?source=seo&feature=invoicing&vertical=tech-agencies
```
In `src/app/register/page.tsx`, these parameters are captured and can be stored in the session or tenant onboarding metadata for CAC/ROAS analytics.
