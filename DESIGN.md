---
name: Cobalt Minimal UI
version: 2.0.0
project: ai-stock-briefing-web (Total Wealth Dashboard)
stack: React 19 + Vite 6 + Tailwind CSS v4 (@tailwindcss/vite) + Recharts + Lucide React
theme_modes:
  - light (:root)
  - dark (html.dark via @custom-variant dark)
wcag_target: AA (4.5:1 normal text, 3:1 large text & UI controls)
---

# Cobalt Minimal UI — Design System Specification

> **Architecture Reference (Current Project Setup):**
> - **Styling Engine:** Tailwind CSS v4 loaded via `@tailwindcss/vite` in `vite.config.js` (no legacy `tailwind.config.*` file). Theme tokens live in `src/index.css` via `@theme`, `:root`, and `html.dark`.
> - **Dark Mode Trigger:** Class-based selector `@custom-variant dark (&:where(.dark, .dark *));` controlled by `<html class="dark">` (initialized synchronously in `index.html` from `localStorage.getItem('wealth-theme')` / `prefers-color-scheme` and managed via `src/context/ThemeContext.jsx` & `src/hooks/useTheme.js`).
> - **Print Engine:** A4 portrait print rules live in `src/index.css` (`@page`, `@media print`, `.print-report-portal`, `.print-report-sheet`, `.no-print`) used by `src/components/wealth/PrintReportModal.jsx`.

---

## 1. Design Philosophy (Cobalt Minimal UI)

**Cobalt Minimal UI** pairs consumer-grade visual clarity with institutional financial precision. Every screen is calm, scannable, and distraction-free so portfolio valuations, P&L deltas, and upcoming dividend cashflows stand out immediately.

### Core Principles
1. **Flat Elevation First:**
   - Standard cards, KPI modules, filter containers, and data tables sit flat on the canvas with **no heavy drop shadows**.
   - Depth and hierarchy come from tonal surface contrast (`Canvas` vs. `Surface Soft` vs. `Card Surface`) and crisp **`1px` structural borders** (`#DEE3E9` in Light Mode, `#23323D` in Dark Mode).
   - Drop shadows are reserved **exclusively** for floating layers: dropdown menus, Recharts hover tooltips, and modal dialogs.
2. **Signature Geometric Identity:**
   - **Capsule / Full Pill (`rounded-full` / `100px`):** Mandatory for **all** buttons, top navigation tabs, sub-tab selectors, search bars, filter chips, and status badges.
   - **Wide Generous Radius (`24px` – `32px`):** Primary content cards, chart containers, and table wrappers use `24px` (`rounded-3xl`); featured **Hero Summary Cards** use `32px` (`rounded-[32px]`).
   - **Structured Form Controls (`8px`):** Standard form inputs, numeric fields, date pickers, and `<select>` dropdowns inside forms/modals use `8px` (`rounded-lg`) for clear distinction from capsule action buttons.
3. **Disciplined Cobalt Blue Accent:**
   - **Cobalt Blue (`#0064E0` Light / `#2E89FF` Dark)** is reserved strictly for high-intent touchpoints: Primary CTA buttons, active interactive highlights, focus rings, key links, and the primary data series in charts.
   - Anchored by the signature **Black-to-Cobalt Hero Summary Card** (`#0A1317` → `#0064E0`) to establish immediate focal hierarchy on overview screens.
4. **Full Light & Dark Mode Parity:**
   - Every surface, border, text tier, semantic status, and chart element has a dedicated Light and Dark token engineered to pass **WCAG AA** contrast (`≥ 4.5:1` for body text, `≥ 3:1` for large numerals and UI borders).

---

## 2. Color Tokens (Light Mode & Dark Mode)

### 2.1 Master Semantic Token Table (100% Parity)

| Token Role | CSS Variable | Light Mode (`:root`) | Dark Mode (`html.dark`) | Usage Notes |
|---|---|---|---|---|
| **Canvas** | `--color-canvas` | `#FFFFFF` | `#0A1317` | Page background (`html`, `body`) |
| **Surface Soft** | `--color-surface-soft` | `#F1F4F7` | `#131D24` | Secondary panels, pill tracks, table headers, subtle hover fills |
| **Card Surface** | `--color-surface-card` | `#FFFFFF` | `#111B22` | Primary analytical cards, KPI cards, chart/table wrappers |
| **Elevated Surface** | `--color-surface-elevated` | `#FFFFFF` | `#16222B` | Floating dropdowns, popovers, modal dialogs |
| **Text Primary (Deep Ink)** | `--color-text-primary` | `#0A1317` | `#F1F4F7` | Headings, KPI figures, primary labels, active emphasis |
| **Text Secondary (Ink)** | `--color-text-secondary` | `#1C1E21` | `#CBD5E1` | Body copy, table values, descriptions |
| **Text Muted (Steel)** | `--color-text-muted` | `#5D6C7B` | `#8595A4` | Captions, metadata, timestamps, axis ticks, helper text |
| **Border / Hairline Soft** | `--color-border-soft` | `#DEE3E9` | `#23323D` | `1px` card borders, table row dividers, section hairlines |
| **Input Border** | `--color-border-input` | `#CED0D4` | `#334654` | Default border for form inputs, selects, and textareas |
| **Brand Primary (Cobalt)** | `--color-brand-primary` | `#0064E0` | `#2E89FF` | Primary CTA background, active highlights, primary chart bars/lines |
| **Brand Primary Deep** | `--color-brand-primary-deep` | `#0457CB` | `#0064E0` | Primary CTA hover/pressed state |
| **Brand Primary Soft** | `--color-brand-primary-soft` | `#0091FF` | `#5CA4FF` | Subtle accent highlights, secondary cobalt chart series |
| **Brand Subtle Tint** | `--color-brand-tint` | `rgba(0, 100, 224, 0.08)` | `rgba(46, 137, 255, 0.16)` | Soft cobalt pill fill, selected row highlight |
| **Focus Ring** | `--color-brand-ring` | `rgba(0, 100, 224, 0.24)` | `rgba(46, 137, 255, 0.32)` | `2px`–`3px` keyboard/input focus ring |
| **Neutral / Marketing Button Bg** | `--color-btn-neutral-bg` | `#000000` | `#F1F4F7` | High-contrast neutral/marketing pill CTA background |
| **Neutral / Marketing Button Text** | `--color-btn-neutral-text` | `#FFFFFF` | `#0A1317` | Label color on Neutral/Marketing pill CTA |
| **Neutral Button Hover** | `--color-btn-neutral-hover` | `#1C1E21` | `#FFFFFF` | Hover fill for Neutral/Marketing pill CTA |
| **Semantic: Success** | `--color-success` | `#31A24C` | `#3FB950` | Positive P&L, `BUY`, `CONFIRMED`, `Holding` positive indicators |
| **Semantic: Success Tint** | `--color-success-tint` | `rgba(49, 162, 76, 0.10)` | `rgba(63, 185, 80, 0.16)` | Success badge/toast background |
| **Semantic: Warning** | `--color-warning` | `#F7B928` | `#F7B928` | Caution states, `ESTIMATED` indicators, gold asset accent |
| **Semantic: Warning Tint** | `--color-warning-tint` | `rgba(247, 185, 40, 0.14)` | `rgba(247, 185, 40, 0.18)` | Warning badge/alert background |
| **Semantic: Attention** | `--color-attention` | `#F2A918` | `#F2A918` | Upcoming XD tags, pending action callouts, attention highlights |
| **Semantic: Attention Tint** | `--color-attention-tint` | `rgba(242, 169, 24, 0.14)` | `rgba(242, 169, 24, 0.18)` | Attention badge background |
| **Semantic: Critical** | `--color-critical` | `#E41E3F` | `#F85149` | Negative P&L, `SELL`, destructive delete actions, error states |
| **Semantic: Critical Tint** | `--color-critical-tint` | `rgba(228, 30, 63, 0.10)` | `rgba(248, 81, 73, 0.16)` | Critical badge/alert background |
| **Hero Gradient Start** | `--color-hero-start` | `#0A1317` | `#0A1317` | Hero Summary Card gradient origin |
| **Hero Gradient End** | `--color-hero-end` | `#0064E0` | `#0064E0` | Hero Summary Card gradient terminus |
| **Hero Text Primary** | `--color-hero-text` | `#FFFFFF` | `#FFFFFF` | Primary text & KPI value inside Hero Summary Card |
| **Hero Text Muted** | `--color-hero-text-muted` | `rgba(241, 244, 247, 0.78)` | `rgba(241, 244, 247, 0.78)` | Sub-labels & helper captions inside Hero Summary Card |
| **Modal Backdrop** | `--color-overlay-backdrop` | `rgba(10, 19, 23, 0.45)` | `rgba(4, 9, 12, 0.72)` | Backdrop scrim behind modals (`backdrop-blur-xs`) |
| **Chart Gridline** | `--color-chart-grid` | `#DEE3E9` | `#23323D` | Recharts dashed CartesianGrid lines |
| **Chart Axis Text** | `--color-chart-axis` | `#5D6C7B` | `#8595A4` | Recharts XAxis / YAxis tick labels |
| **Chart Tooltip Bg** | `--color-chart-tooltip-bg` | `#FFFFFF` | `#111B22` | Recharts custom tooltip card background |
| **Chart Tooltip Border** | `--color-chart-tooltip-border` | `#DEE3E9` | `#334654` | Recharts custom tooltip card border |

### 2.2 CSS Variables Reference (`src/index.css` Blueprint)

> The block below defines the canonical CSS Custom Properties compatible with Tailwind CSS v4 (`@import "tailwindcss";` + `@custom-variant dark (&:where(.dark, .dark *));`) when migrating `src/index.css` in a future implementation pass.

```css
:root {
  color-scheme: light;

  /* Surfaces */
  --color-canvas: #FFFFFF;
  --color-surface-soft: #F1F4F7;
  --color-surface-card: #FFFFFF;
  --color-surface-elevated: #FFFFFF;

  /* Typography */
  --color-text-primary: #0A1317;
  --color-text-secondary: #1C1E21;
  --color-text-muted: #5D6C7B;

  /* Borders */
  --color-border-soft: #DEE3E9;
  --color-border-input: #CED0D4;

  /* Brand (Cobalt) */
  --color-brand-primary: #0064E0;
  --color-brand-primary-deep: #0457CB;
  --color-brand-primary-soft: #0091FF;
  --color-brand-tint: rgba(0, 100, 224, 0.08);
  --color-brand-ring: rgba(0, 100, 224, 0.24);

  /* Neutral / Marketing Button */
  --color-btn-neutral-bg: #000000;
  --color-btn-neutral-text: #FFFFFF;
  --color-btn-neutral-hover: #1C1E21;

  /* Semantic */
  --color-success: #31A24C;
  --color-success-tint: rgba(49, 162, 76, 0.10);
  --color-warning: #F7B928;
  --color-warning-tint: rgba(247, 185, 40, 0.14);
  --color-attention: #F2A918;
  --color-attention-tint: rgba(242, 169, 24, 0.14);
  --color-critical: #E41E3F;
  --color-critical-tint: rgba(228, 30, 63, 0.10);

  /* Hero Gradient & Overlays */
  --color-hero-start: #0A1317;
  --color-hero-end: #0064E0;
  --color-hero-text: #FFFFFF;
  --color-hero-text-muted: rgba(241, 244, 247, 0.78);
  --color-overlay-backdrop: rgba(10, 19, 23, 0.45);

  /* Charts */
  --color-chart-grid: #DEE3E9;
  --color-chart-axis: #5D6C7B;
  --color-chart-tooltip-bg: #FFFFFF;
  --color-chart-tooltip-border: #DEE3E9;

  /* Geometry */
  --radius-input: 8px;
  --radius-card-sm: 16px;
  --radius-card: 24px;
  --radius-hero: 32px;
  --radius-pill: 100px;
}

html.dark {
  color-scheme: dark;

  /* Surfaces */
  --color-canvas: #0A1317;
  --color-surface-soft: #131D24;
  --color-surface-card: #111B22;
  --color-surface-elevated: #16222B;

  /* Typography */
  --color-text-primary: #F1F4F7;
  --color-text-secondary: #CBD5E1;
  --color-text-muted: #8595A4;

  /* Borders */
  --color-border-soft: #23323D;
  --color-border-input: #334654;

  /* Brand (Cobalt — lifted for dark-surface contrast) */
  --color-brand-primary: #2E89FF;
  --color-brand-primary-deep: #0064E0;
  --color-brand-primary-soft: #5CA4FF;
  --color-brand-tint: rgba(46, 137, 255, 0.16);
  --color-brand-ring: rgba(46, 137, 255, 0.32);

  /* Neutral / Marketing Button */
  --color-btn-neutral-bg: #F1F4F7;
  --color-btn-neutral-text: #0A1317;
  --color-btn-neutral-hover: #FFFFFF;

  /* Semantic */
  --color-success: #3FB950;
  --color-success-tint: rgba(63, 185, 80, 0.16);
  --color-warning: #F7B928;
  --color-warning-tint: rgba(247, 185, 40, 0.18);
  --color-attention: #F2A918;
  --color-attention-tint: rgba(242, 169, 24, 0.18);
  --color-critical: #F85149;
  --color-critical-tint: rgba(248, 81, 73, 0.16);

  /* Hero Gradient & Overlays */
  --color-hero-start: #0A1317;
  --color-hero-end: #0064E0;
  --color-hero-text: #FFFFFF;
  --color-hero-text-muted: rgba(241, 244, 247, 0.78);
  --color-overlay-backdrop: rgba(4, 9, 12, 0.72);

  /* Charts */
  --color-chart-grid: #23323D;
  --color-chart-axis: #8595A4;
  --color-chart-tooltip-bg: #111B22;
  --color-chart-tooltip-border: #334654;
}
```

---

## 3. Typography & Spacing

### 3.1 Font Family Stack
- **Primary Stack (UI, Headings, Thai & Latin):**
  ```css
  --font-sans: 'Optimistic VF', 'Noto Sans Thai', 'Helvetica', 'Arial', sans-serif;
  --font-display: 'Optimistic VF', 'Noto Sans Thai', 'Helvetica', 'Arial', sans-serif;
  ```
- **Thai Typography Rule:** `'Noto Sans Thai'` ensures crisp Thai vowels, tone marks, and legibility at small sizes (`12px`–`14px`) without vertical clipping; always apply `line-height >= 1.45` for Thai body paragraphs.
- **Financial Numerals (Mandatory):** Every currency figure (`฿`, `$`, `HK$`), share count, NAV, percentage, date, KPI metric, and table column **must** include `.tabular-nums`:
  ```css
  .tabular-nums {
    font-variant-numeric: tabular-nums slashed-zero;
    font-feature-settings: "tnum" 1, "zero" 1;
  }
  ```

### 3.2 Type Scale

| Role | Desktop Size | Mobile Size | Weight | Line Height | Letter Spacing | Usage |
|---|---|---|---|---|---|---|
| **Hero Display** | `48px` – `64px` | `32px` – `40px` | `700` | `1.08` – `1.12` | `-0.03em` | Hero Net Worth / Total Portfolio Value (`tabular-nums`) |
| **Heading XL (H1)** | `32px` – `36px` | `24px` – `28px` | `700` | `1.20` | `-0.025em` | Primary page titles & major module headers |
| **Heading LG (H2)** | `24px` – `28px` | `20px` – `22px` | `700` | `1.25` | `-0.02em` | Section titles, primary KPI card numbers |
| **Heading MD (H3)** | `18px` – `20px` | `16px` – `18px` | `600` | `1.35` | `-0.015em` | Card headers, modal titles, chart headings |
| **Body LG** | `16px` | `15px` | `400` / `500` | `1.50` | `0em` | Primary reading text, briefing summaries |
| **Body MD (Base)** | `14px` | `14px` | `400` / `500` | `1.50` | `0em` | Standard table cells, form inputs, descriptions |
| **Label / Pill** | `13px` – `14px` | `12px` – `13px` | `600` | `1.30` | `0.005em` | Pill buttons, nav tabs, table headers |
| **Caption / Meta** | `12px` | `12px` | `400` / `500` | `1.40` | `0.01em` | Timestamps, FX sub-notes, badges, axis ticks |

### 3.3 Spacing, Radius & Elevation System
- **Base Grid:** `4px` micro-step / `8px` layout rhythm.
  - `4px` (`space-1`): Tight badge icon gaps, stacked micro-labels.
  - `8px` (`space-2`): Gap between pill chips, compact inline controls.
  - `12px` (`space-3`): Gap between action buttons, form label-to-input rhythm (`6px–8px`).
  - `16px` (`space-4`): Standard grid gutter on mobile/tablet, compact card padding.
  - `24px` (`space-6`): Standard desktop card padding (`p-6`), vertical section spacing (`space-y-6`).
  - `32px` (`space-8`): Hero Card internal padding (`p-6 sm:p-8`), max-width page horizontal margins (`max-w-[1440px]`).
- **Radius Scale:**
  - `8px` (`rounded-lg`): Text inputs, number inputs, date inputs, `<select>`, `<textarea>`.
  - `16px` (`rounded-2xl`): Compact inset summary boxes, alert banners, tooltip cards.
  - `24px` (`rounded-3xl`): Standard content cards, KPI cards, chart cards, table wrappers, modals.
  - `32px` (`rounded-[32px]`): Hero Summary Cards.
  - `100px` (`rounded-full`): All buttons, navigation tabs, sub-tabs, search pills, filter pills, status badges, circular icon toggles.
- **Elevation Tiers (Flat-First):**
  - **Tier 0 (Canvas):** No border, no shadow (`var(--color-canvas)`).
  - **Tier 1 (Standard Card / Table):** Flat `var(--color-surface-card)` + `1px solid var(--color-border-soft)` + **no shadow (`shadow-none`)**.
  - **Tier 2 (Floating Popover / Tooltip):** `var(--color-surface-elevated)` + `1px solid var(--color-border-soft)` + subtle ambient shadow (`0 8px 24px -6px rgba(10, 19, 23, 0.12)` Light / `0 12px 28px -6px rgba(0, 0, 0, 0.55)` Dark).
  - **Tier 3 (Modal Dialog):** `var(--color-surface-elevated)` + `1px solid var(--color-border-soft)` + `24px` radius + scrim `var(--color-overlay-backdrop)` with `backdrop-filter: blur(4px)`.

---

## 4. Component Standards (Light Mode & Dark Mode)

### 4.1 Top Navigation Bar
- **Container:** Sticky top (`sticky top-0 z-40`), height `64px`–`72px`, translucent frosted surface (`bg-white/90` Light / `bg-[#0A1317]/90` Dark with `backdrop-blur-md`), bottom hairline `1px solid var(--color-border-soft)`, no drop shadow.
- **Category Pill Tabs (Main Tabs & Stock Sub-Tabs):**
  - Every tab item uses `rounded-full` (`100px`), `px-4 py-2`, `text-sm font-semibold`, smooth `150ms` color transition.
  - **Light Mode:**
    - *Active:* Solid **Deep Ink** `#0A1317` fill, `#FFFFFF` text (alternative Cobalt `#0064E0` allowed for secondary sub-tab emphasis).
    - *Inactive:* Transparent or `#F1F4F7` pill track, `#5D6C7B` text, hover fill `#F1F4F7` + `#0A1317` text.
  - **Dark Mode:**
    - *Active:* Solid **Cobalt** `#2E89FF` fill with `#FFFFFF` text **or** solid **White** `#F1F4F7` fill with `#0A1317` text (pick one consistently per navigation tier: White pill for Top Main Nav, Cobalt pill for Sub-Tabs).
    - *Inactive:* Transparent or `#131D24` pill track, `#8595A4` text, hover fill `#131D24` + `#F1F4F7` text.
- **Search Pill:**
  - `rounded-full` (`100px`), height `40px`, fill `var(--color-surface-soft)` (`#F1F4F7` Light / `#131D24` Dark), border `1px solid var(--color-border-soft)`, leading `Search` icon (`16px`, `var(--color-text-muted)`).
  - Focus state: border `var(--color-brand-primary)` + ring `var(--color-brand-ring)`.
- **Theme Toggle Button (Light / Dark Switcher):**
  - Strictly circular **`40px × 40px`** (`h-10 w-10 rounded-full`), centered `Sun` / `Moon` icon (`18px`).
  - *Light Mode:* Surface `#F1F4F7`, border `1px solid #DEE3E9`, icon `#0A1317`, hover `#DEE3E9`.
  - *Dark Mode:* Surface `#131D24`, border `1px solid #23323D`, icon `#F1F4F7`, hover `#23323D`.

### 4.2 Hero Summary Card
Used as the centerpiece header card on **Total Wealth Dashboard** and **Stock Portfolio Overview**.
- **Shape & Surface:**
  - Border radius: **`32px`** (`rounded-[32px]`), padding `24px` mobile / `32px` desktop.
  - Background gradient (consistent brand anchor in both modes):
    ```css
    background: linear-gradient(135deg, #0A1317 0%, #072959 52%, #0064E0 100%);
    ```
  - Border: `1px solid rgba(255, 255, 255, 0.12)` (especially crisp in Dark Mode against `#0A1317` canvas).
- **Content Hierarchy:**
  - Top label pill or eyebrow (`12px`–`13px`, `rgba(241, 244, 247, 0.78)`), e.g., *"มูลค่าความมั่งคั่งสุทธิรวม (Total Net Worth)"*.
  - Primary Valuation Figure: **Hero Display** (`48px`–`64px` desktop, `32px`–`40px` mobile), bold `#FFFFFF`, `.tabular-nums`.
  - Sub-KPI Strip (3–4 compact inline metrics separated by subtle `1px solid rgba(255,255,255,0.14)` dividers): Total Cost, Unrealized P&L (green `#3FB950` / red `#F85149` pill on dark translucent tint), ROI %, Cash / Allocation summary.
- **Dual-CTA Pill Buttons (`rounded-full`):**
  - **Primary CTA (inside Hero):** Solid `#FFFFFF` background, `#0A1317` text (`font-semibold px-5 py-2.5 rounded-full`), hover `#F1F4F7`.
  - **Secondary CTA (inside Hero):** Translucent glass pill `rgba(255, 255, 255, 0.14)`, border `1px solid rgba(255, 255, 255, 0.28)`, `#FFFFFF` text, hover `rgba(255, 255, 255, 0.22)`.

### 4.3 Buttons, Form Inputs & Modals
- **Buttons (All `rounded-full` / `100px`, min height `38px`–`44px`):**
  - **Primary Cobalt CTA:**
    - *Light:* Bg `#0064E0`, hover `#0457CB`, text `#FFFFFF`.
    - *Dark:* Bg `#2E89FF`, hover `#0064E0`, text `#FFFFFF`.
  - **Neutral / Marketing CTA:**
    - *Light:* Bg `#000000`, hover `#1C1E21`, text `#FFFFFF`.
    - *Dark:* Bg `#F1F4F7`, hover `#FFFFFF`, text `#0A1317`.
  - **Secondary Outline Pill:**
    - *Light:* Bg `#FFFFFF`, border `1px solid #DEE3E9`, text `#0A1317`, hover `#F1F4F7`.
    - *Dark:* Bg `#111B22`, border `1px solid #23323D`, text `#F1F4F7`, hover `#131D24`.
  - **Destructive Pill:**
    - *Light:* Bg `#E41E3F`, text `#FFFFFF` (or soft outline `#E41E3F` on `rgba(228,30,63,0.10)`).
    - *Dark:* Bg `#F85149`, text `#FFFFFF` (or soft outline `#F85149` on `rgba(248,81,73,0.16)`).
- **Form Inputs & Selects:**
  - Border radius: **`8px`** (`rounded-lg`), height `40px`–`44px`, padding `8px 12px`.
  - *Light:* Bg `#FFFFFF`, border `1px solid #CED0D4`, text `#0A1317`, placeholder `#5D6C7B`, focus border `#0064E0` + `0 0 0 3px rgba(0, 100, 224, 0.20)`.
  - *Dark:* Bg `#131D24`, border `1px solid #334654`, text `#F1F4F7`, placeholder `#8595A4`, focus border `#2E89FF` + `0 0 0 3px rgba(46, 137, 255, 0.28)`.
- **Modals:**
  - Container: `24px` radius (`rounded-3xl`), `var(--color-surface-elevated)`, `1px solid var(--color-border-soft)`, sticky header & footer separated by `1px solid var(--color-border-soft)`, close button (`36px` circular pill).

### 4.4 Data Tables & Status Badges
- **Table Container:**
  - Flat surface (`var(--color-surface-card)`), outer border `1px solid var(--color-border-soft)`, **`24px` radius (`rounded-3xl`)**, `overflow-hidden`, horizontal scroll wrapper (`overflow-x-auto`) for mobile safety.
- **Header Row (`<thead>`):**
  - Background `var(--color-surface-soft)` (`#F1F4F7` Light / `#131D24` Dark), text `12px` semibold `var(--color-text-muted)`, bottom border `1px solid var(--color-border-soft)`.
- **Data Rows (`<tbody>`):**
  - Minimum row height `48px`–`56px`, thin `1px` divider `var(--color-border-soft)`.
  - Hover state: `rgba(241, 244, 247, 0.7)` Light / `rgba(19, 29, 36, 0.85)` Dark.
  - All numeric columns (Shares, Cost, Price, DPS, WHT%, THB Value, P&L, ROI%) **must** be right-aligned (`text-right`) with `.tabular-nums`.
- **Capsule Status Badges (All `rounded-full`, `px-2.5 py-0.5`, `text-xs font-semibold`, `1px` tinted border):**

| Badge | Meaning | Light Mode (Bg / Text / Border) | Dark Mode (Bg / Text / Border) |
|---|---|---|---|
| **`Holding`** | Active position (`holding_amount > 0`) | `rgba(0,100,224,0.08)` / `#0064E0` / `rgba(0,100,224,0.22)` | `rgba(46,137,255,0.16)` / `#5CA4FF` / `rgba(46,137,255,0.32)` |
| **`Watchlist`** | Tracked, not held | `#F1F4F7` / `#5D6C7B` / `#DEE3E9` | `#131D24` / `#CBD5E1` / `#23323D` |
| **`Closed`** | Exited / sold position | `#F1F4F7` / `#5D6C7B` / `#CED0D4` | `#131D24` / `#8595A4` / `#334654` |
| **`BUY`** | Purchase / Switch-In | `rgba(49,162,76,0.10)` / `#237A37` / `rgba(49,162,76,0.28)` | `rgba(63,185,80,0.16)` / `#3FB950` / `rgba(63,185,80,0.34)` |
| **`SELL`** | Sale / Switch-Out | `rgba(228,30,63,0.10)` / `#C81936` / `rgba(228,30,63,0.28)` | `rgba(248,81,73,0.16)` / `#F85149` / `rgba(248,81,73,0.34)` |
| **`ESTIMATED`** | Projected dividend / XD (`คาดการณ์`) | `rgba(242,169,24,0.14)` / `#9A6700` / `rgba(242,169,24,0.34)` | `rgba(247,185,40,0.18)` / `#F7B928` / `rgba(247,185,40,0.36)` |
| **`CONFIRMED`** | Announced dividend / XD (`ประกาศแล้ว`) | `rgba(49,162,76,0.10)` / `#237A37` / `rgba(49,162,76,0.28)` | `rgba(63,185,80,0.16)` / `#3FB950` / `rgba(63,185,80,0.34)` |
| **`PAID`** | Received dividend (`รับแล้ว`) | `rgba(0,100,224,0.08)` / `#0064E0` / `rgba(0,100,224,0.24)` | `rgba(46,137,255,0.16)` / `#5CA4FF` / `rgba(46,137,255,0.34)` |

### 4.5 Charts (Recharts)
- **Container:** Standard flat card (`24px` radius, `1px solid var(--color-border-soft)`, `p-5` or `p-6`), always wrapped in `<ResponsiveContainer width="100%" height={...}>`.
- **Series Color Palette (Cobalt Shades + Semantic Colors):**

| Series Role / Asset Class | Light Mode Hex | Dark Mode Hex | Usage |
|---|---|---|---|
| **Primary / Stocks** | `#0064E0` | `#2E89FF` | Primary line/area/bar series, Stocks allocation |
| **Cobalt Deep / RMF-LTF** | `#0457CB` | `#0064E0` | Secondary cobalt bar, Retirement funds |
| **Cobalt Soft / PVD** | `#0091FF` | `#5CA4FF` | Tertiary cobalt series, PVD / Paid dividends |
| **Success / Confirmed / Cash** | `#31A24C` | `#3FB950` | Confirmed dividends, positive growth, cash liquidity |
| **Warning / Gold / Estimated** | `#F7B928` | `#F7B928` | Gold bars (`GOLD_TH`), Estimated dividends |
| **Attention / Coop & Insurance** | `#F2A918` | `#F2A918` | Coop shares / Insurance savings |
| **Slate / Crypto / Neutral** | `#5D6C7B` | `#8595A4` | Neutral baseline, cost reference line, auxiliary series |
| **Critical / Drawdown** | `#E41E3F` | `#F85149` | Negative P&L bars, stop-loss / downside reference line |

- **Axes & Gridlines:**
  - `CartesianGrid`: `strokeDasharray="3 3"`, `vertical={false}`, `stroke={isDark ? '#23323D' : '#DEE3E9'}`.
  - `XAxis` & `YAxis`: `tick={{ fill: isDark ? '#8595A4' : '#5D6C7B', fontSize: 12 }}`, `tickLine={false}`, `axisLine={false}` (or hairline `#DEE3E9` / `#23323D` on XAxis only). Format currency ticks compactly (`฿10k`, `฿1.2M`) in `tabular-nums`.
- **Tooltips:**
  - Custom React tooltip component using `16px` radius (`rounded-2xl`), `var(--color-chart-tooltip-bg)`, `1px solid var(--color-chart-tooltip-border)`, Tier 2 floating shadow, bold header (`var(--color-text-primary)`), and `.tabular-nums` values.
  - Hover cursor: `rgba(0, 100, 224, 0.06)` Light / `rgba(46, 137, 255, 0.10)` Dark.

### 4.6 Print / PDF Safety (`PrintReportModal`)
To ensure professional paper & PDF reports regardless of the user's active screen theme:
1. **Forced Light Palette on Print:** `PrintReportModal` (`.print-report-portal` and `.print-report-sheet`) and `@media print` in `src/index.css` **must always enforce** pure white background (`#FFFFFF !important`), deep ink text (`#0A1317 !important`), subtle print dividers (`#DEE3E9`), and `color-scheme: light !important` — **even when `html.dark` is active**.
2. **Hero & Gradient Override in Print:** Never print solid dark-background Hero gradients across A4 pages (wastes ink and reduces legibility). In print sheets, convert summary blocks to flat white cards with `1px solid #DEE3E9` borders and `#0064E0` accent borders/headers.
3. **Pagination Integrity:** Preserve existing `.no-print`, `.print-avoid-break`, `.print-heading-keep`, `thead { display: table-header-group; }`, and `tr { break-inside: avoid; }` rules on `@page { size: A4 portrait; margin: 12mm; }`.

---

## 5. Do's & Don'ts

| Category | Do | Don't |
|---|---|---|
| **Geometry** | Use `rounded-full` (`100px`) on every button, tab, search pill, filter chip, and status badge; `24px–32px` on cards; `8px` on form inputs. | **Never** use sharp/square buttons (`rounded`, `rounded-md`) or rectangular status badges. |
| **Elevation** | Keep standard cards, KPI blocks, and tables **flat** with `1px solid var(--color-border-soft)`. | **Never** add thick/heavy drop shadows (`shadow-md`, `shadow-lg`) to normal cards or table containers. |
| **Color Discipline** | Reserve Cobalt (`#0064E0` / `#2E89FF`) for primary actions, active states, and lead chart series; use semantic greens/ambers/reds strictly for financial meaning. | **Never** introduce garish off-palette neon colors (hot pink, lime, saturated purple) that compete with P&L and Cobalt accents. |
| **Typography** | Apply `.tabular-nums` on every price, quantity, percentage, date, and chart axis; maintain generous line-height for Thai text (`Noto Sans Thai`). | **Never** display shifting proportional digits in tables or KPI cards, and never truncate Thai tone marks with cramped line-heights. |
| **Light / Dark Parity** | Define and test every component in both `:root` (Light) and `html.dark` (Dark) using the paired semantic tokens above. | **Never** hardcode Light-only hexes (`bg-white`, `text-black`) without their exact Dark Mode counterpart (`dark:bg-[#111B22]`, `dark:text-[#F1F4F7]`). |
| **Print / PDF** | Keep `PrintReportModal` and `@media print` strictly white-background (`#FFFFFF`) with dark ink (`#0A1317`). | **Never** allow Dark Mode canvas (`#0A1317`) or dark card surfaces to leak into printed PDF exports. |
