---
name: Executive Analytics Engine
colors:
  surface: '#f8f9ff'
  surface-dim: '#cbdbf5'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e5eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d3e4fe'
  on-surface: '#0b1c30'
  on-surface-variant: '#3f4850'
  inverse-surface: '#213145'
  inverse-on-surface: '#eaf1ff'
  outline: '#707881'
  outline-variant: '#bfc7d2'
  surface-tint: '#006398'
  primary: '#006194'
  on-primary: '#ffffff'
  primary-container: '#007bb9'
  on-primary-container: '#fdfcff'
  inverse-primary: '#93ccff'
  secondary: '#565e74'
  on-secondary: '#ffffff'
  secondary-container: '#dae2fd'
  on-secondary-container: '#5c647a'
  tertiary: '#006947'
  on-tertiary: '#ffffff'
  tertiary-container: '#00855b'
  on-tertiary-container: '#f5fff6'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#cce5ff'
  primary-fixed-dim: '#93ccff'
  on-primary-fixed: '#001d31'
  on-primary-fixed-variant: '#004b73'
  secondary-fixed: '#dae2fd'
  secondary-fixed-dim: '#bec6e0'
  on-secondary-fixed: '#131b2e'
  on-secondary-fixed-variant: '#3f465c'
  tertiary-fixed: '#6ffbbe'
  tertiary-fixed-dim: '#4edea3'
  on-tertiary-fixed: '#002113'
  on-tertiary-fixed-variant: '#005236'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
typography:
  display-lg:
    fontFamily: Hanken Grotesk
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.03em
  display-lg-mobile:
    fontFamily: Hanken Grotesk
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Hanken Grotesk
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Hanken Grotesk
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: Hanken Grotesk
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: IBM Plex Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: -0.005em
  body-md:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: 0em
  body-sm:
    fontFamily: IBM Plex Sans
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
    letterSpacing: 0.005em
  label-md:
    fontFamily: IBM Plex Sans
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.04em
  label-sm:
    fontFamily: IBM Plex Sans
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 14px
    letterSpacing: 0.03em
  numeric-stat:
    fontFamily: IBM Plex Sans
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.02em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-desktop: 1.5rem
  margin: 1rem
  margin-tablet: 1.5rem
  margin-desktop: 2rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
  space-2xl: 3rem
---

## Brand & Style

The design system establishes an executive-grade financial intelligence interface centered on institutional precision, structural clarity, and high-density legibility. Engineered for portfolio managers, corporate treasurers, and quantitative analysts, the aesthetic rejects superficial ornamentation in favor of crisp visual hierarchy and rigorous metric presentation. 

Drawing from modern technical minimalism, the UI mirrors the operational speed of modern engineering suites combined with the authoritative permanence of institutional finance. Surfaces convey calm control: pure white layered containers sit over a cool slate base, anchored by surgical border lines and a commanding cobalt accent. Every interaction prioritizes computational transparency, zero ambiguity in state transitions, and effortless scanning across large sets of financial telemetry.

## Colors

The palette leverages high-contrast light mode tokens designed for prolonged data synthesis without visual fatigue.

- **Primary (`#0284C7`):** Authoritative sky-cobalt reserved strictly for primary actions, active navigational states, execution focus triggers, and verified data highlights.
- **Secondary (`#0F172A`):** Deep obsidian slate. Serves as the bedrock for high-contrast primary metrics, headers, and dominant interface text.
- **Tertiary (`#10B981`):** Precision financial emerald indicating positive variance, liquidity growth, and confirmed ledger states. Accompanied in system feedback by Rose (`#F43F5E`) for drawdown, deficit, or critical thresholds.
- **Neutral (`#64748B`):** Cool slate balancing metadata labels, secondary indicators, structural borders (`#E2E8F0` / `#F1F5F9`), and inactive track states.

The background field stays fixed at `#F8FAFC`, while analytical card containers utilize `#FFFFFF` to ensure high contrast separation and clean tabular presentation.

## Typography

The typographic hierarchy pairs the structured modernity of **Hanken Grotesk** for analytical headlines and KPIs with the systematic utilitarian discipline of **IBM Plex Sans** for running data, field descriptors, and operational body copy.

All numeric metric outputs, balance indicators, ledger tables, and currency listings enforce `font-feature-settings: "tnum" 1, "zero" 1` (tabular figures and slashed zero). This ensures uniform character width across dynamically updating tickers, maintaining strict horizontal and vertical alignment throughout dense multi-column financial layouts.

## Layout & Spacing

The system runs on an 8-point baseline grid, shifting to 4-point increments for atomic component density (stat badges, table cells, micro-sparklines).

- **Layout Structure:** An asymmetric 12-column adaptive fluid grid. Desktop interfaces incorporate a condensed 260px structural left navigation dock, a primary data canvas spanning the center, and a modular 340px right panel dedicated to instant trade execution or deep-dive telemetry.
- **Breakpoints:**
  - **Desktop (1280px+):** Full 12-column density with persistent split panes, `1.5rem` gutters, and `2rem` screen margins.
  - **Tablet (768px – 1279px):** Reflows into an 8-column canvas. Secondary action panels collapse into tabbed side-drawers, with `1rem` gutters and `1.5rem` margins.
  - **Mobile (< 768px):** Single-column stacked stream. Complex tables convert to horizontally pannable containers or partitioned ledger cards, maintaining `1rem` safe margins.

## Elevation & Depth

Spatial layering relies on low-contrast structural outlines and subtle tonal separation rather than heavy skeuomorphic drop shadows.

- **Base Layer:** The overarching viewport is flooded with `#F8FAFC`.
- **Card Tier:** Analytical cards and panels utilize `#FFFFFF` backed by a 1px solid border (`#E2E8F0`). Under natural light, they project an ultra-diffused atmospheric shadow: `0 1px 2px 0 rgba(15, 23, 42, 0.04), 0 1px 3px 0 rgba(15, 23, 42, 0.02)`.
- **Raised & Flyout Tier:** Popovers, contextual metric tooltips, and floating filter docks sit on `#FFFFFF` with a reinforced border (`#CBD5E1`) and a directional drop shadow: `0 4px 6px -1px rgba(15, 23, 42, 0.06), 0 2px 4px -2px rgba(15, 23, 42, 0.04)`.
- **Modal Tier:** Executive confirmation dialogs layer over an obsidian backdrop blur (`rgba(15, 23, 42, 0.25)` backdrop-filter: `blur(4px)`), carrying a crisp boundary and elevated depth: `0 20px 25px -5px rgba(15, 23, 42, 0.08), 0 8px 10px -6px rgba(15, 23, 42, 0.04)`.

## Shapes

The design system enforces a disciplined `roundedness: 1` profile to evoke precision engineering and financial restraint.

- Standard buttons, input modules, chips, and data cells apply an intentional `0.25rem` (4px) corner radius.
- Cards, modal containers, and elevated chart modules scale systematically to `0.5rem` (`rounded-lg` / 8px).
- Status indicator pills and delta tags represent the sole exception: they use a full circular profile (`rounded-full`) to delineate categorical and state indicators from actionable input fields and containers.

## Components

### Buttons
- **Primary:** Background `#0284C7`, text `#FFFFFF`, borderless, padding `0.5rem 1rem`. Active state shifts to `#0369A1`. Focus introduces a 2px offset ring in `#38BDF8`.
- **Secondary:** Background `#FFFFFF`, text `#0F172A`, 1px solid `#E2E8F0`. Hover triggers background `#F8FAFC` and border `#CBD5E1`.
- **Ghost/Tertiary:** Transparent base, text `#64748B`, hover text `#0F172A`, background hover `#F1F5F9`.

### Cards & Metric Modules
- Encased in `#FFFFFF` with a unified 1px border in `#E2E8F0`.
- Interior padding strictly set to `1.25rem` or `1.5rem`.
- Metric blocks display upper label in `label-sm` (`#64748B`, uppercase tracking), followed by large `numeric-stat` value (`#0F172A`), balanced below by delta pills and inline SVG sparklines.

### Status Pills & Variance Tags
- **Positive Delta:** Background `#ECFDF5`, text `#047857`, 1px border `#A7F3D0`. Includes a preceding upward micro-chevron.
- **Negative Delta:** Background `#FFF1F2`, text `#BE123C`, 1px border `#FECDD3`. Includes a preceding downward micro-chevron.
- **Neutral / Pending:** Background `#F1F5F9`, text `#475569`, 1px border `#E2E8F0`.

### Tables & Ledgers
- Table headers use `label-sm` in `#64748B` with a bottom border `#E2E8F0` and background `#F8FAFC`.
- Rows enforce a fixed height of `44px` for high-density analysis or `56px` for standard accounts view.
- Row division applied via 1px border `#F1F5F9`. Row hover transitions to `#F8FAFC`.
- Numeric data cells are strictly right-aligned with tabular figures enabled.

### Form Inputs & Selectors
- Default container `#FFFFFF` with 1px `#CBD5E1` border.
- Text color `#0F172A`, placeholder `#94A3B8`.
- Focused state replaces border with `#0284C7` and an ambient 2px glow ring (`rgba(2, 132, 199, 0.15)`).

### Sparklines & Micro-Charts
- Integrated sparklines feature a line weight of `1.5px` without point markers except on active hover crosshairs.
- Paths use `#0284C7` for neutral telemetry, `#10B981` for gains, and `#F43F5E` for declines, with a subtle vertical gradient fill fading to zero opacity at the baseline.