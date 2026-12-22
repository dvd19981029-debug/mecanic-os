import { saveDatabase, setActiveUser } from '../../app.js?v=100';
import { showToast, html, safe, escapeHtml } from '../utils.js?v=72';

const LANDING_CLAY_STYLES = `
    :where(html, body, #app, .app-container, .main-content, #view-container, main):has(.landing-clay) {
        padding: 0 !important;
        margin: 0 !important;
        background: #eef1f6 !important;
        max-inline-size: none !important;
    }

    .landing-clay {
        --clay-canvas: #eef1f6;
        --clay-canvas-warm: #f4f1ea;
        --clay-surface: #faf9f6;
        --clay-surface-pure: #ffffff;
        --clay-surface-tint: #f1f4f9;
        --clay-well: #e4e8f0;
        --clay-ink: #182132;
        --clay-ink-soft: #465266;
        --clay-ink-muted: #5a667a;
        --clay-border: rgba(255, 255, 255, 0.88);
        --clay-line: rgba(24, 33, 50, 0.08);

        --clay-cobalt: #2855d6;
        --clay-cobalt-soft: #e6edfc;
        --clay-cobalt-ink: #1d40a8;
        --clay-emerald: #15803d;
        --clay-emerald-soft: #e4f4eb;
        --clay-emerald-ink: #115e30;
        --clay-terracotta: #d45525;
        --clay-terracotta-soft: #fbece5;
        --clay-amber: #b45309;
        --clay-amber-soft: #faefd9;
        --clay-plum: #6d3ec4;
        --clay-plum-soft: #efe9fb;
        --clay-teal: #0f766e;
        --clay-teal-soft: #e2f3f1;
        --clay-rose: #be2b3c;
        --clay-rose-soft: #f9e8ea;

        --clay-radius-sm: 16px;
        --clay-radius-md: 24px;
        --clay-radius-lg: 32px;
        --clay-radius-pill: 999px;

        --clay-shadow-sm:
            0 10px 20px -10px rgba(24, 33, 50, 0.16),
            0 4px 8px -4px rgba(24, 33, 50, 0.08),
            inset 0 4px 8px rgba(255, 255, 255, 0.92),
            inset 0 -5px 10px rgba(154, 165, 188, 0.24);
        --clay-shadow-md:
            0 20px 36px -14px rgba(24, 33, 50, 0.16),
            0 8px 16px -6px rgba(24, 33, 50, 0.08),
            inset 0 7px 12px rgba(255, 255, 255, 0.95),
            inset 0 -9px 16px rgba(152, 163, 186, 0.26);
        --clay-shadow-lg:
            0 28px 48px -18px rgba(24, 33, 50, 0.18),
            0 10px 20px -8px rgba(24, 33, 50, 0.09),
            inset 0 8px 14px rgba(255, 255, 255, 0.96),
            inset 0 -10px 18px rgba(148, 160, 184, 0.28);
        --clay-shadow-well:
            inset 0 6px 12px rgba(132, 145, 170, 0.26),
            inset 0 -4px 8px rgba(255, 255, 255, 0.85);

        color-scheme: light;
        overflow-y: auto;
        overflow-x: clip;
        block-size: 100dvh;
        background: linear-gradient(165deg, var(--clay-canvas-warm) 0%, var(--clay-canvas) 52%, #e9edf4 100%);
        color: var(--clay-ink);
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
        line-height: 1.55;
        scroll-behavior: smooth;
        scrollbar-gutter: stable;
    }

    @supports (background: linear-gradient(in oklab, white, black)) {
        .landing-clay {
            background: linear-gradient(165deg in oklab, var(--clay-canvas-warm) 0%, var(--clay-canvas) 52%, #e9edf4 100%);
        }
    }

    .landing-clay :where(h1, h2, h3) {
        font-family: 'Outfit', system-ui, sans-serif;
        color: var(--clay-ink);
        text-wrap: balance;
        letter-spacing: -0.02em;
    }

    .landing-clay :where(p, li) {
        text-wrap: pretty;
    }

    .landing-clay :where(a, button):focus-visible {
        outline: 3px solid var(--clay-cobalt);
        outline-offset: 3px;
    }

    .landing-clay .clay-shell {
        inline-size: min(100% - 2rem, 1180px);
        margin-inline: auto;
    }

    /* Clay surface primitives */
    .landing-clay .clay-card {
        background: var(--clay-surface);
        border: 1px solid var(--clay-border);
        border-radius: var(--clay-radius-lg);
        corner-shape: squircle;
        box-shadow: var(--clay-shadow-md);
    }

    .landing-clay .clay-well {
        background: var(--clay-well);
        border: 1px solid rgba(255, 255, 255, 0.6);
        border-radius: var(--clay-radius-md);
        corner-shape: squircle;
        box-shadow: var(--clay-shadow-well);
    }

    /* Tactile Clay Buttons */
    .landing-clay .clay-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.55rem;
        min-block-size: 46px;
        padding-block: 0.75rem;
        padding-inline: 1.5rem;
        border-radius: 18px;
        corner-shape: squircle;
        border: 1px solid transparent;
        font-family: 'Outfit', system-ui, sans-serif;
        font-weight: 700;
        font-size: 1rem;
        line-height: 1.2;
        text-decoration: none;
        cursor: pointer;
        transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.18s ease, background-color 0.18s ease;
        user-select: none;
    }

    .landing-clay .clay-btn-sm {
        min-block-size: 40px;
        padding-block: 0.5rem;
        padding-inline: 1.05rem;
        border-radius: var(--clay-radius-pill);
        font-size: 0.875rem;
    }

    .landing-clay .clay-btn-lg {
        min-block-size: 54px;
        padding-block: 0.95rem;
        padding-inline: 2rem;
        font-size: 1.05rem;
    }

    .landing-clay .clay-btn-primary {
        background: var(--clay-cobalt);
        color: #ffffff;
        border-color: rgba(255, 255, 255, 0.28);
        box-shadow:
            0 14px 26px -8px rgba(40, 85, 214, 0.44),
            0 4px 10px -4px rgba(24, 33, 50, 0.2),
            inset 0 5px 9px rgba(255, 255, 255, 0.32),
            inset 0 -6px 11px rgba(17, 36, 108, 0.45);
    }

    .landing-clay .clay-btn-primary:hover {
        background: color-mix(in oklab, var(--clay-cobalt) 92%, white);
        transform: translateY(-2px);
    }

    .landing-clay .clay-btn-primary:active {
        transform: translateY(1px) scale(0.99);
        box-shadow:
            0 6px 12px -6px rgba(40, 85, 214, 0.4),
            inset 0 4px 8px rgba(17, 36, 108, 0.35);
    }

    .landing-clay .clay-btn-secondary {
        background: var(--clay-surface-pure);
        color: var(--clay-ink);
        border-color: var(--clay-border);
        box-shadow: var(--clay-shadow-sm);
    }

    .landing-clay .clay-btn-secondary:hover {
        background: #ffffff;
        transform: translateY(-2px);
        box-shadow: var(--clay-shadow-md);
    }

    .landing-clay .clay-btn-secondary:active {
        transform: translateY(1px) scale(0.99);
    }

    .landing-clay .clay-btn-emerald {
        background: var(--clay-emerald);
        color: #ffffff;
        border-color: rgba(255, 255, 255, 0.28);
        box-shadow:
            0 14px 26px -8px rgba(21, 128, 61, 0.42),
            0 4px 10px -4px rgba(24, 33, 50, 0.18),
            inset 0 5px 9px rgba(255, 255, 255, 0.3),
            inset 0 -6px 11px rgba(11, 74, 36, 0.45);
    }

    .landing-clay .clay-btn-emerald:hover {
        background: color-mix(in oklab, var(--clay-emerald) 92%, white);
        transform: translateY(-2px);
    }

    .landing-clay .clay-btn-emerald:active {
        transform: translateY(1px) scale(0.99);
    }

    .landing-clay .clay-link-reset {
        background: none;
        border: none;
        color: var(--clay-ink-soft);
        text-decoration: underline;
        text-underline-offset: 4px;
        font-size: 0.875rem;
        font-weight: 500;
        cursor: pointer;
        padding: 0.4rem 0.6rem;
        border-radius: 10px;
    }

    .landing-clay .clay-link-reset:hover {
        color: var(--clay-ink);
    }

    /* Sticky Floating Clay Header */
    .landing-clay .clay-header-wrap {
        position: sticky;
        inset-block-start: 0.75rem;
        z-index: 100;
        padding-inline: 1rem;
        padding-block-start: 0.75rem;
    }

    .landing-clay .clay-top-nav {
        inline-size: min(100%, 1180px);
        margin-inline: auto;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
        padding-block: 0.65rem;
        padding-inline: 1.1rem;
        background: rgba(250, 249, 246, 0.92);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(255, 255, 255, 0.95);
        border-radius: var(--clay-radius-pill);
        box-shadow:
            0 14px 28px -14px rgba(24, 33, 50, 0.18),
            inset 0 5px 10px rgba(255, 255, 255, 0.95),
            inset 0 -5px 10px rgba(156, 167, 190, 0.22);
    }

    .landing-clay .clay-brand {
        display: inline-flex;
        align-items: center;
        gap: 0.6rem;
        font-family: 'Outfit', system-ui, sans-serif;
        font-size: 1.35rem;
        font-weight: 800;
        color: var(--clay-ink);
        text-decoration: none;
        flex-shrink: 0;
    }

    .landing-clay .clay-brand-mark {
        inline-size: 38px;
        block-size: 38px;
        border-radius: 13px;
        corner-shape: squircle;
        display: grid;
        place-items: center;
        background: var(--clay-cobalt);
        color: #ffffff;
        font-size: 1.05rem;
        box-shadow:
            0 8px 14px -6px rgba(40, 85, 214, 0.45),
            inset 0 4px 6px rgba(255, 255, 255, 0.34),
            inset 0 -4px 7px rgba(17, 36, 108, 0.42);
    }

    .landing-clay .clay-brand-accent {
        color: var(--clay-cobalt);
    }

    .landing-clay .clay-header-btns {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
        justify-content: flex-end;
    }

    /* Hero Section */
    .landing-clay .clay-hero {
        padding-block: clamp(2.5rem, 5vw, 4.5rem) clamp(2.5rem, 4vw, 3.5rem);
    }

    .landing-clay .clay-hero-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
        gap: clamp(2rem, 4vw, 3.25rem);
        align-items: center;
    }

    .landing-clay .clay-pill {
        display: inline-flex;
        align-items: center;
        gap: 0.55rem;
        padding-block: 0.45rem;
        padding-inline: 1rem;
        border-radius: var(--clay-radius-pill);
        background: var(--clay-surface);
        border: 1px solid var(--clay-border);
        box-shadow: var(--clay-shadow-sm);
        font-size: 0.84rem;
        font-weight: 700;
        color: var(--clay-cobalt-ink);
        margin-block-end: 1.35rem;
    }

    .landing-clay .clay-pill-dot {
        inline-size: 9px;
        block-size: 9px;
        border-radius: 50%;
        background: var(--clay-emerald);
        box-shadow: inset 0 2px 3px rgba(255, 255, 255, 0.5), 0 0 0 3px var(--clay-emerald-soft);
        flex-shrink: 0;
    }

    .landing-clay .clay-hero-title {
        font-size: clamp(2.15rem, 1.35rem + 2.6vw, 3.6rem);
        font-weight: 800;
        line-height: 1.1;
        margin-block: 0 1.25rem;
    }

    .landing-clay .clay-hero-lead {
        color: var(--clay-ink-soft);
        font-size: clamp(1rem, 0.92rem + 0.35vw, 1.15rem);
        line-height: 1.65;
        max-inline-size: 56ch;
        margin-block: 0 2rem;
    }

    .landing-clay .clay-hero-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.9rem;
        align-items: center;
    }

    .landing-clay .clay-hero-active-actions {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.75rem;
    }

    /* Sculpted Hero Metrics Board */
    .landing-clay .clay-metrics-tray {
        padding: 1.35rem;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 1rem;
    }

    .landing-clay .clay-metric-block {
        background: var(--clay-surface);
        border: 1px solid var(--clay-border);
        border-radius: 22px;
        corner-shape: squircle;
        padding: 1.35rem 1.25rem;
        box-shadow: var(--clay-shadow-sm);
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    .landing-clay .clay-metric-block--wide {
        grid-column: 1 / -1;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        background: linear-gradient(145deg, #ffffff 0%, var(--clay-cobalt-soft) 100%);
    }

    .landing-clay .clay-metric-value {
        font-family: 'Outfit', system-ui, sans-serif;
        font-size: clamp(1.65rem, 1.3rem + 1vw, 2.2rem);
        font-weight: 800;
        line-height: 1.1;
    }

    .landing-clay .clay-metric-value--cobalt { color: var(--clay-cobalt); }
    .landing-clay .clay-metric-value--emerald { color: var(--clay-emerald); }
    .landing-clay .clay-metric-value--terracotta { color: var(--clay-terracotta); }

    .landing-clay .clay-metric-label {
        color: var(--clay-ink-soft);
        font-size: 0.875rem;
        font-weight: 600;
    }

    /* Sections */
    .landing-clay .clay-section {
        padding-block: clamp(3rem, 6vw, 4.75rem);
    }

    .landing-clay .clay-section-head {
        text-align: center;
        margin-block-end: clamp(2rem, 4vw, 3rem);
    }

    .landing-clay .clay-eyebrow {
        display: inline-block;
        padding-block: 0.3rem;
        padding-inline: 0.9rem;
        border-radius: var(--clay-radius-pill);
        background: var(--clay-cobalt-soft);
        color: var(--clay-cobalt-ink);
        font-weight: 700;
        font-size: 0.8rem;
        letter-spacing: 0.04em;
        margin-block-end: 0.75rem;
        box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.8), inset 0 -2px 4px rgba(40, 85, 214, 0.14);
    }

    .landing-clay .clay-eyebrow--teal {
        background: var(--clay-teal-soft);
        color: var(--clay-teal);
    }

    .landing-clay .clay-eyebrow--emerald {
        background: var(--clay-emerald-soft);
        color: var(--clay-emerald-ink);
    }

    .landing-clay .clay-section-title {
        font-size: clamp(1.75rem, 1.25rem + 1.8vw, 2.6rem);
        font-weight: 800;
        line-height: 1.15;
        margin-block: 0 0.75rem;
    }

    .landing-clay .clay-section-sub {
        color: var(--clay-ink-soft);
        max-inline-size: 60ch;
        margin-inline: auto;
        font-size: 1rem;
    }

    /* Comparison Cards */
    .landing-clay .clay-compare-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
        gap: 1.5rem;
    }

    .landing-clay .clay-compare-card {
        padding: clamp(1.6rem, 3vw, 2.25rem);
        display: flex;
        flex-direction: column;
        gap: 1.15rem;
    }

    .landing-clay .clay-compare-card--chaos {
        background: linear-gradient(160deg, #faf7f7 0%, #f5ecee 100%);
    }

    .landing-clay .clay-compare-card--control {
        background: linear-gradient(160deg, #ffffff 0%, #eaf6ef 100%);
    }

    .landing-clay .clay-compare-list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 0.85rem;
        color: var(--clay-ink-soft);
        font-size: 0.94rem;
    }

    .landing-clay .clay-compare-card--control .clay-compare-list {
        color: var(--clay-ink);
    }

    .landing-clay .clay-compare-list li {
        display: flex;
        gap: 0.7rem;
        align-items: flex-start;
    }

    .landing-clay .clay-bullet {
        inline-size: 24px;
        block-size: 24px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        flex-shrink: 0;
        font-size: 0.75rem;
        margin-block-start: 0.1rem;
    }

    .landing-clay .clay-bullet--rose {
        background: var(--clay-rose-soft);
        color: var(--clay-rose);
        box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.8), 0 3px 6px rgba(190, 43, 60, 0.16);
    }

    .landing-clay .clay-bullet--emerald {
        background: var(--clay-emerald);
        color: #ffffff;
        box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.35), 0 4px 8px rgba(21, 128, 61, 0.25);
    }

    /* Clay Icon Tiles */
    .landing-clay .clay-tile {
        inline-size: 52px;
        block-size: 52px;
        border-radius: 18px;
        corner-shape: squircle;
        display: grid;
        place-items: center;
        font-size: 1.3rem;
        flex-shrink: 0;
        box-shadow:
            0 10px 18px -8px rgba(24, 33, 50, 0.22),
            inset 0 4px 7px rgba(255, 255, 255, 0.72),
            inset 0 -5px 9px rgba(24, 33, 50, 0.14);
    }

    .landing-clay .clay-tile--cobalt { background: var(--clay-cobalt-soft); color: var(--clay-cobalt); }
    .landing-clay .clay-tile--emerald { background: var(--clay-emerald-soft); color: var(--clay-emerald); }
    .landing-clay .clay-tile--teal { background: var(--clay-teal-soft); color: var(--clay-teal); }
    .landing-clay .clay-tile--amber { background: var(--clay-amber-soft); color: var(--clay-amber); }
    .landing-clay .clay-tile--plum { background: var(--clay-plum-soft); color: var(--clay-plum); }
    .landing-clay .clay-tile--terracotta { background: var(--clay-terracotta-soft); color: var(--clay-terracotta); }
    .landing-clay .clay-tile--rose { background: var(--clay-rose-soft); color: var(--clay-rose); }

    /* Modules Grid with Subgrid Alignment */
    .landing-clay .clay-modules-band {
        background: rgba(255, 255, 255, 0.45);
        border-block: 1px solid rgba(255, 255, 255, 0.85);
    }

    .landing-clay .clay-modules-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
        gap: 1.35rem;
    }

    .landing-clay .clay-module-card {
        padding: 1.65rem;
        border-radius: var(--clay-radius-md);
        display: grid;
        grid-template-rows: auto auto 1fr;
        gap: 0.75rem;
        transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease;
    }

    .landing-clay .clay-module-card:hover {
        transform: translateY(-4px);
        box-shadow: var(--clay-shadow-lg);
    }

    .landing-clay .clay-module-card h3 {
        font-size: 1.12rem;
        font-weight: 700;
        margin: 0;
    }

    .landing-clay .clay-module-card p {
        color: var(--clay-ink-soft);
        font-size: 0.9rem;
        line-height: 1.55;
        margin: 0;
    }

    /* DTE Section + Realistic Tactile Thermal Receipt */
    .landing-clay .clay-dte-panel {
        padding: clamp(1.75rem, 4vw, 3rem);
        background: linear-gradient(155deg, #fcfdfb 0%, #e9f4ee 100%);
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr));
        gap: clamp(1.75rem, 4vw, 2.75rem);
        align-items: center;
    }

    .landing-clay .clay-dte-list {
        list-style: none;
        padding: 0;
        margin: 1.5rem 0 0 0;
        display: flex;
        flex-direction: column;
        gap: 0.7rem;
        color: var(--clay-ink);
        font-size: 0.94rem;
    }

    .landing-clay .clay-dte-list li {
        display: flex;
        gap: 0.65rem;
        align-items: flex-start;
    }

    .landing-clay .clay-dte-list i {
        color: var(--clay-emerald);
        margin-block-start: 0.2rem;
    }

    .landing-clay .clay-receipt-bay {
        padding: 1.1rem;
    }

    .landing-clay .clay-receipt-paper {
        background: #ffffff;
        color: var(--clay-ink);
        border-radius: 18px;
        corner-shape: squircle;
        padding: 1.5rem 1.35rem;
        box-shadow:
            0 12px 24px -10px rgba(24, 33, 50, 0.16),
            inset 0 2px 4px rgba(255, 255, 255, 1);
        border: 1px solid rgba(24, 33, 50, 0.06);
    }

    .landing-clay .clay-receipt-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
        padding-block-end: 0.8rem;
        margin-block-end: 0.9rem;
        border-block-end: 1px dashed rgba(24, 33, 50, 0.18);
    }

    .landing-clay .clay-receipt-badge {
        background: var(--clay-emerald-soft);
        color: var(--clay-emerald-ink);
        font-size: 0.72rem;
        font-weight: 800;
        padding: 0.25rem 0.65rem;
        border-radius: var(--clay-radius-pill);
        letter-spacing: 0.04em;
    }

    .landing-clay .clay-receipt-body {
        font-family: ui-monospace, 'SFMono-Regular', Menlo, monospace;
        font-size: 0.8rem;
        color: var(--clay-ink-soft);
        line-height: 1.65;
    }

    .landing-clay .clay-receipt-divider {
        border-block-start: 1px dashed rgba(24, 33, 50, 0.2);
        margin-block: 0.6rem;
    }

    .landing-clay .clay-receipt-row {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
    }

    .landing-clay .clay-receipt-total {
        display: flex;
        justify-content: space-between;
        color: var(--clay-ink);
        font-weight: 800;
        font-size: 0.92rem;
    }

    .landing-clay .clay-receipt-qr {
        text-align: center;
        margin-block-start: 1rem;
        padding-block-start: 0.85rem;
        border-block-start: 1px dashed rgba(24, 33, 50, 0.15);
        color: var(--clay-emerald-ink);
        font-size: 0.76rem;
        font-weight: 700;
    }

    /* Pricing Section */
    .landing-clay .clay-plans-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
        gap: 1.75rem;
        align-items: stretch;
    }

    .landing-clay .clay-plan-card {
        padding: clamp(1.75rem, 3.5vw, 2.4rem);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 1.75rem;
        position: relative;
    }

    .landing-clay .clay-plan-card--featured {
        background: linear-gradient(165deg, #ffffff 0%, #e7f5ed 100%);
        border: 2px solid color-mix(in oklab, var(--clay-emerald) 35%, white);
        box-shadow:
            0 26px 44px -16px rgba(21, 128, 61, 0.22),
            0 10px 18px -8px rgba(24, 33, 50, 0.08),
            inset 0 8px 14px rgba(255, 255, 255, 0.96),
            inset 0 -10px 18px rgba(21, 128, 61, 0.14);
    }

    .landing-clay .clay-plan-ribbon {
        position: absolute;
        inset-block-start: -15px;
        inset-inline-start: 50%;
        transform: translateX(-50%);
        background: var(--clay-emerald);
        color: #ffffff;
        font-family: 'Outfit', system-ui, sans-serif;
        font-size: 0.75rem;
        font-weight: 800;
        padding: 0.4rem 1.25rem;
        border-radius: var(--clay-radius-pill);
        white-space: nowrap;
        letter-spacing: 0.03em;
        box-shadow:
            0 10px 18px -6px rgba(21, 128, 61, 0.42),
            inset 0 3px 5px rgba(255, 255, 255, 0.32);
    }

    .landing-clay .clay-plan-tag {
        display: inline-block;
        padding: 0.3rem 0.9rem;
        border-radius: var(--clay-radius-pill);
        font-size: 0.76rem;
        font-weight: 800;
        letter-spacing: 0.04em;
        margin-block-end: 0.85rem;
    }

    .landing-clay .clay-plan-tag--cobalt {
        background: var(--clay-cobalt-soft);
        color: var(--clay-cobalt-ink);
    }

    .landing-clay .clay-plan-tag--emerald {
        background: var(--clay-emerald-soft);
        color: var(--clay-emerald-ink);
    }

    .landing-clay .clay-price-table {
        overflow: hidden;
        margin-block: 1.5rem;
    }

    .landing-clay .clay-price-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1rem;
        padding: 1rem 1.15rem;
    }

    .landing-clay .clay-price-row:not(:last-child) {
        border-block-end: 1px solid var(--clay-line);
    }

    .landing-clay .clay-price-row--highlight-cobalt {
        background: rgba(40, 85, 214, 0.07);
    }

    .landing-clay .clay-price-row--highlight-emerald {
        background: rgba(21, 128, 61, 0.09);
    }

    .landing-clay .clay-price-figure {
        font-family: 'Outfit', system-ui, sans-serif;
        font-size: 1.5rem;
        font-weight: 800;
        color: var(--clay-ink);
        display: block;
        line-height: 1.15;
    }

    .landing-clay .clay-price-meta {
        color: var(--clay-ink-muted);
        font-size: 0.76rem;
        display: block;
    }

    .landing-clay .clay-plan-features {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        font-size: 0.92rem;
        color: var(--clay-ink-soft);
    }

    .landing-clay .clay-plan-card--featured .clay-plan-features {
        color: var(--clay-ink);
    }

    .landing-clay .clay-plan-features li {
        display: flex;
        gap: 0.65rem;
        align-items: flex-start;
    }

    /* Final CTA */
    .landing-clay .clay-cta-box {
        padding: clamp(2.25rem, 5vw, 3.75rem) clamp(1.5rem, 4vw, 3rem);
        text-align: center;
        background: linear-gradient(155deg, #ffffff 0%, #eaeffa 100%);
    }

    .landing-clay .clay-cta-box p {
        color: var(--clay-ink-soft);
        font-size: 1.05rem;
        max-inline-size: 56ch;
        margin-inline: auto;
        margin-block: 0 2rem;
    }

    /* Footer */
    .landing-clay .clay-footer {
        margin-block-start: 2rem;
        padding-block: 2.5rem;
        background: rgba(250, 249, 246, 0.85);
        border-block-start: 1px solid rgba(255, 255, 255, 0.9);
        color: var(--clay-ink-soft);
        font-size: 0.875rem;
    }

    .landing-clay .clay-footer-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 1.25rem;
    }

    .landing-clay .clay-footer-links {
        display: flex;
        gap: 0.65rem;
        align-items: center;
        flex-wrap: wrap;
    }

    .landing-clay .clay-footer-chip {
        color: var(--clay-ink);
        text-decoration: none;
        font-size: 0.82rem;
        font-weight: 600;
        padding: 0.45rem 0.95rem;
        border-radius: var(--clay-radius-pill);
        background: var(--clay-surface-pure);
        border: 1px solid var(--clay-border);
        box-shadow: var(--clay-shadow-sm);
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        transition: transform 0.18s ease, box-shadow 0.18s ease;
    }

    .landing-clay .clay-footer-chip:hover {
        transform: translateY(-2px);
    }

    /* Pending state card */
    .landing-clay .clay-pending-wrap {
        min-block-size: 100dvh;
        display: grid;
        place-items: center;
        padding: 2rem 1rem;
    }

    .landing-clay .clay-pending-card {
        inline-size: min(100%, 620px);
        text-align: center;
        padding: clamp(2rem, 4vw, 3rem);
    }

    /* Progressive-enhancement scroll reveal (Modern Web Guidance) */
    @media (prefers-reduced-motion: no-preference) {
        @supports ((animation-timeline: view()) and (animation-range: entry)) {
            @keyframes clayReveal {
                from {
                    opacity: 0;
                    transform: translateY(20px) scale(0.985);
                }
                to {
                    opacity: 1;
                    transform: translateY(0) scale(1);
                }
            }

            .landing-clay .clay-reveal {
                animation: clayReveal auto linear both;
                animation-timeline: view();
                animation-range: entry 0% entry 28%;
            }
        }
    }

    @media (max-width: 900px) {
        .landing-clay .clay-hero-grid {
            grid-template-columns: 1fr;
            text-align: center;
        }

        .landing-clay .clay-hero-lead {
            margin-inline: auto;
        }

        .landing-clay .clay-hero-actions {
            justify-content: center;
        }

        .landing-clay .clay-hero-active-actions {
            align-items: center;
        }
    }

    @media (max-width: 600px) {
        .landing-clay .clay-header-wrap {
            inset-block-start: 0.5rem;
            padding-inline: 0.65rem;
        }

        .landing-clay .clay-top-nav {
            padding-block: 0.55rem;
            padding-inline: 0.85rem;
        }

        .landing-clay .clay-brand {
            font-size: 1.15rem;
        }

        .landing-clay .clay-brand-mark {
            inline-size: 32px;
            block-size: 32px;
            font-size: 0.92rem;
        }

        .landing-clay .clay-btn-sm {
            padding-inline: 0.8rem;
            font-size: 0.8rem;
        }

        .landing-clay .clay-hero-actions {
            flex-direction: column;
            align-items: stretch;
        }

        .landing-clay .clay-metrics-tray {
            grid-template-columns: 1fr;
        }

        .landing-clay .clay-metric-block--wide {
            flex-direction: column;
            align-items: flex-start;
        }

        .landing-clay .clay-plan-ribbon {
            white-space: normal;
            text-align: center;
            max-inline-size: calc(100% - 2rem);
        }
    }

    @media (forced-colors: active) {
        .landing-clay .clay-card,
        .landing-clay .clay-well,
        .landing-clay .clay-btn,
        .landing-clay .clay-top-nav {
            border: 2px solid CanvasText;
            box-shadow: none;
        }
    }
`;

export function renderLanding(container) {
    const db = window.getDatabase ? window.getDatabase() : {};
    const saas = (db && db.saas_state) || { status: 'guest' };

    // Telemetría: Registrar visita a la Landing de forma no bloqueante
    try {
        const ds = window.dataService || (typeof dataService !== 'undefined' ? dataService : null);
        if (ds && ds.saas && typeof ds.saas.logAnalyticsEvent === 'function') {
            ds.saas.logAnalyticsEvent('page_view', {
                target: 'landing_view',
                label: 'Visita a Landing Page'
            });
        }
    } catch (e) {
        console.warn("Landing view telemetry skipped:", e);
    }

    // Vista si la solicitud del taller está en estado de revisión
    if (saas.status === 'pending') {
        const workshopName = (saas.workshopData && saas.workshopData.nombre) || 'Nuevo Taller';
        container.innerHTML = html`
            <div class="landing-page-wrapper landing-clay">
                <style>${safe(LANDING_CLAY_STYLES)}</style>
                <div class="clay-pending-wrap">
                    <div class="saas-container clay-card clay-pending-card">
                        <div class="clay-tile clay-tile--amber" style="margin-inline: auto; margin-block-end: 1.5rem; inline-size: 76px; block-size: 76px; font-size: 2rem; border-radius: 26px;">
                            <i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i>
                        </div>
                        <h2 style="font-size: 2rem; font-weight: 800; margin-block: 0 1rem;">Solicitud en Revisión</h2>
                        <p style="color: var(--clay-ink-soft); line-height: 1.65; margin-block: 0 2rem; font-size: 1.02rem;">
                            Tu solicitud para registrar el taller <strong style="color: var(--clay-ink);">${escapeHtml(workshopName)}</strong> está siendo validada por el equipo de administración de Mecanic OS.<br><br>
                            Te notificaremos una vez que tu cuenta sea aprobada para que puedas firmar los términos y comenzar a facturar.
                        </p>
                        <div style="display:flex; justify-content:center;">
                            <button id="btn-reset-saas-guest" type="button" class="clay-btn clay-btn-primary">
                                <i class="fa-solid fa-house" aria-hidden="true"></i> Regresar al Inicio
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        const resetPendingBtn = document.getElementById('btn-reset-saas-guest');
        if (resetPendingBtn) {
            resetPendingBtn.addEventListener('click', () => {
                db.saas_state = { status: 'guest', workshopData: null, termsSigned: false };
                saveDatabase(db);
                window.location.hash = 'landing';
                if (typeof handleRouting === 'function') handleRouting();
            });
        }
        return;
    }

    let actionButtonsHTML = '';
    let topButtonsHTML = '';

    if (saas.status === 'active') {
        const workshopName = (saas.workshopData && saas.workshopData.nombre) || 'Mecanic OS';
        topButtonsHTML = `
            <div class="landing-header-btns clay-header-btns">
                <a href="#taller-dashboard" data-track-cta="panel_access" class="clay-btn clay-btn-primary clay-btn-sm">
                    <i class="fa-solid fa-gauge-high" aria-hidden="true"></i> <span class="nav-btn-text">Mi Panel</span>
                </a>
            </div>
        `;

        actionButtonsHTML = `
            <div class="clay-hero-active-actions">
                <a href="#taller-dashboard" data-track-cta="panel_access" class="clay-btn clay-btn-primary clay-btn-lg">
                    <i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Ingresar a ${escapeHtml(workshopName)}
                </a>
                <button id="btn-landing-reset" type="button" class="clay-link-reset">
                    <i class="fa-solid fa-arrow-right-from-bracket" aria-hidden="true"></i> Desconectar taller de esta PC / Usar otra cuenta
                </button>
            </div>
        `;
    } else {
        topButtonsHTML = `
            <div class="landing-header-btns clay-header-btns">
                <a href="#lock-screen" data-track-cta="login_cta" class="clay-btn clay-btn-secondary clay-btn-sm">
                    <i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> <span>Entrar</span>
                </a>
                <a href="#registro" data-track-cta="register_cta" class="clay-btn clay-btn-primary clay-btn-sm">
                    <i class="fa-solid fa-rocket" aria-hidden="true"></i> <span>Registrar</span>
                </a>
            </div>
        `;

        actionButtonsHTML = `
            <div class="hero-actions-container clay-hero-actions">
                <a href="#registro" data-track-cta="register_cta" class="clay-btn clay-btn-primary clay-btn-lg hero-btn-main">
                    <i class="fa-solid fa-rocket" aria-hidden="true"></i> Empezar Prueba Gratuita
                </a>
                <a href="#lock-screen" data-track-cta="login_cta" class="clay-btn clay-btn-secondary clay-btn-lg hero-btn-sec">
                    <i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Acceso a Taller
                </a>
            </div>
        `;
    }

    container.innerHTML = html`
        <div class="landing-page-wrapper landing-clay">
            <style>${safe(LANDING_CLAY_STYLES)}</style>

            <!-- TOP NAVBAR -->
            <div class="clay-header-wrap">
                <header class="landing-top-nav clay-top-nav">
                    <div class="logo landing-logo clay-brand">
                        <span class="clay-brand-mark" aria-hidden="true">
                            <i class="fa-solid fa-gears"></i>
                        </span>
                        <span>Mecanic<span class="clay-brand-accent">OS</span></span>
                    </div>

                    ${safe(topButtonsHTML)}
                </header>
            </div>

            <main>
                <!-- HERO SECTION -->
                <section class="landing-hero clay-hero">
                    <div class="clay-shell clay-hero-grid">
                        <div>
                            <div class="clay-pill">
                                <span class="clay-pill-dot" aria-hidden="true"></span>
                                <span>Diseñado para Talleres en El Salvador</span>
                            </div>

                            <h1 class="clay-hero-title">
                                El Sistema Operativo Todo-en-Uno para tu Taller Automotriz
                            </h1>

                            <p class="clay-hero-lead">
                                Controla recepción vehicular, presupuestos con semáforo, inventario con kárdex, facturación electrónica DTE certificada por Hacienda y planilla de ley en una sola plataforma en la nube.
                            </p>

                            ${safe(actionButtonsHTML)}
                        </div>

                        <!-- STATS BOARD -->
                        <div class="landing-stats-grid clay-well clay-metrics-tray">
                            <div class="clay-metric-block clay-metric-block--wide">
                                <div>
                                    <div class="clay-metric-value clay-metric-value--cobalt">100% DTE</div>
                                    <div class="clay-metric-label">Hacienda El Salvador (MH)</div>
                                </div>
                                <div class="clay-tile clay-tile--cobalt" aria-hidden="true">
                                    <i class="fa-solid fa-file-invoice"></i>
                                </div>
                            </div>

                            <div class="clay-metric-block">
                                <div class="clay-tile clay-tile--emerald" aria-hidden="true" style="margin-block-end: 0.4rem;">
                                    <i class="fa-solid fa-bolt"></i>
                                </div>
                                <div class="clay-metric-value clay-metric-value--emerald">&lt; 3 Seg</div>
                                <div class="clay-metric-label">Emisión &amp; Firma de Facturas</div>
                            </div>

                            <div class="clay-metric-block">
                                <div class="clay-tile clay-tile--terracotta" aria-hidden="true" style="margin-block-end: 0.4rem;">
                                    <i class="fa-solid fa-clipboard-check"></i>
                                </div>
                                <div class="clay-metric-value clay-metric-value--terracotta">21 Puntos</div>
                                <div class="clay-metric-label">Diagnóstico Digital en Móvil</div>
                            </div>
                        </div>
                    </div>
                </section>

                <!-- PROBLEMAS QUE RESUELVE -->
                <section id="soluciones" class="clay-section">
                    <div class="clay-shell">
                        <div class="clay-section-head">
                            <span class="clay-eyebrow">Problemas Reales, Soluciones Claras</span>
                            <h2 class="clay-section-title">¿Por qué los talleres eligen Mecanic OS?</h2>
                        </div>

                        <div class="clay-compare-grid">
                            <div class="clay-card clay-compare-card clay-compare-card--chaos clay-reveal">
                                <div class="clay-tile clay-tile--rose" aria-hidden="true">
                                    <i class="fa-solid fa-triangle-exclamation"></i>
                                </div>
                                <h3 style="font-size: 1.28rem; font-weight: 800; margin: 0;">Sin Mecanic OS (El Caos Típico)</h3>
                                <ul class="clay-compare-list">
                                    <li>
                                        <span class="clay-bullet clay-bullet--rose" aria-hidden="true"><i class="fa-solid fa-xmark"></i></span>
                                        <span>Hojas de papel perdidas, reclamos de rayones no documentados.</span>
                                    </li>
                                    <li>
                                        <span class="clay-bullet clay-bullet--rose" aria-hidden="true"><i class="fa-solid fa-xmark"></i></span>
                                        <span>Facturar en el portal de Hacienda es lento y se digitan datos dos veces.</span>
                                    </li>
                                    <li>
                                        <span class="clay-bullet clay-bullet--rose" aria-hidden="true"><i class="fa-solid fa-xmark"></i></span>
                                        <span>No se sabe con certeza qué repuestos hay en stock ni cuánto se le debe pagar a cada mecánico.</span>
                                    </li>
                                    <li>
                                        <span class="clay-bullet clay-bullet--rose" aria-hidden="true"><i class="fa-solid fa-xmark"></i></span>
                                        <span>Descuadre de caja al cierre del día.</span>
                                    </li>
                                </ul>
                            </div>

                            <div class="clay-card clay-compare-card clay-compare-card--control clay-reveal">
                                <div class="clay-tile clay-tile--emerald" aria-hidden="true">
                                    <i class="fa-solid fa-circle-check"></i>
                                </div>
                                <h3 style="font-size: 1.28rem; font-weight: 800; margin: 0;">Con Mecanic OS (Control Total)</h3>
                                <ul class="clay-compare-list">
                                    <li>
                                        <span class="clay-bullet clay-bullet--emerald" aria-hidden="true"><i class="fa-solid fa-check"></i></span>
                                        <span>Ingreso digital con fotos de inventario, nivel de gasolina y firma del cliente en pantalla.</span>
                                    </li>
                                    <li>
                                        <span class="clay-bullet clay-bullet--emerald" aria-hidden="true"><i class="fa-solid fa-check"></i></span>
                                        <span>Facturación Electrónica en 1 clic que liquida el presupuesto y emite DTE con QR oficial.</span>
                                    </li>
                                    <li>
                                        <span class="clay-bullet clay-bullet--emerald" aria-hidden="true"><i class="fa-solid fa-check"></i></span>
                                        <span>Kárdex automatizado, alerta de stock mínimo y cálculo exacto de comisiones y nómina legal.</span>
                                    </li>
                                    <li>
                                        <span class="clay-bullet clay-bullet--emerald" aria-hidden="true"><i class="fa-solid fa-check"></i></span>
                                        <span>Control de apertura y corte de caja diario con registro ciego de billetes.</span>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </div>
                </section>

                <!-- MÓDULOS DEL SISTEMA -->
                <section id="modulos" class="clay-section clay-modules-band">
                    <div class="clay-shell">
                        <div class="clay-section-head">
                            <span class="clay-eyebrow clay-eyebrow--teal">Módulos Integrados</span>
                            <h2 class="clay-section-title">Todo lo que necesitas para operar tu taller</h2>
                            <p class="clay-section-sub">
                                Diseñado específicamente para el flujo real de trabajo: Patio ➔ Taller ➔ Caja ➔ Contabilidad.
                            </p>
                        </div>

                        <div class="clay-modules-grid">
                            <article class="clay-card clay-module-card clay-reveal">
                                <div class="clay-tile clay-tile--cobalt" aria-hidden="true">
                                    <i class="fa-solid fa-file-signature"></i>
                                </div>
                                <h3>Recepción &amp; Hoja de Ingreso</h3>
                                <p>
                                    Registra datos del vehículo, inventario físico de accesorios, kilometraje, nivel de combustible y firma digital de conformidad del cliente al recibir el auto.
                                </p>
                            </article>

                            <article class="clay-card clay-module-card clay-reveal">
                                <div class="clay-tile clay-tile--emerald" aria-hidden="true">
                                    <i class="fa-solid fa-clipboard-check"></i>
                                </div>
                                <h3>Inspección 21 Puntos</h3>
                                <p>
                                    Diagnóstico visual interactivo por semáforo (Verde, Amarillo, Rojo) de frenos, suspensión, fluidos, luces y llantas para entregar un reporte profesional al cliente.
                                </p>
                            </article>

                            <article class="clay-card clay-module-card clay-reveal">
                                <div class="clay-tile clay-tile--teal" aria-hidden="true">
                                    <i class="fa-solid fa-file-invoice-dollar"></i>
                                </div>
                                <h3>Presupuestos y Cotizaciones</h3>
                                <p>
                                    Generador de presupuestos con cálculo automático de repuestos, mano de obra, descuentos, promociones, IVA y retenciones. Exportación e impresión limpia.
                                </p>
                            </article>

                            <article class="clay-card clay-module-card clay-reveal">
                                <div class="clay-tile clay-tile--amber" aria-hidden="true">
                                    <i class="fa-solid fa-cubes-stacked"></i>
                                </div>
                                <h3>Control Visual de Taller (Kanban)</h3>
                                <p>
                                    Tablero para seguir el estado de cada vehículo (En Espera, En Reparación, Esperando Repuestos, Terminado) y asignar técnicos responsables.
                                </p>
                            </article>

                            <article class="clay-card clay-module-card clay-reveal">
                                <div class="clay-tile clay-tile--emerald" aria-hidden="true">
                                    <i class="fa-solid fa-wallet"></i>
                                </div>
                                <h3>Facturador DTE &amp; Venta Rápida</h3>
                                <p>
                                    Emisión de Facturas Electrónicas (FE) y Crédito Fiscal (CCF) con transmisión al Ministerio de Hacienda en tiempo real, descarga de JSON firmado y ticket térmico.
                                </p>
                            </article>

                            <article class="clay-card clay-module-card clay-reveal">
                                <div class="clay-tile clay-tile--plum" aria-hidden="true">
                                    <i class="fa-solid fa-cash-register"></i>
                                </div>
                                <h3>Caja Diaria &amp; Cuentas x Cobrar</h3>
                                <p>
                                    Apertura con saldo base, control de cobros en efectivo/tarjeta/transferencia, arqueo de billetes y seguimiento de créditos otorgados a clientes con abonos.
                                </p>
                            </article>

                            <article class="clay-card clay-module-card clay-reveal">
                                <div class="clay-tile clay-tile--terracotta" aria-hidden="true">
                                    <i class="fa-solid fa-boxes-stacked"></i>
                                </div>
                                <h3>Inventario &amp; Kárdex</h3>
                                <p>
                                    Catálogo de repuestos, costos, precios de venta, control de existencias mínimas y registro automático de entradas por compra y salidas por facturación.
                                </p>
                            </article>

                            <article class="clay-card clay-module-card clay-reveal">
                                <div class="clay-tile clay-tile--cobalt" aria-hidden="true">
                                    <i class="fa-solid fa-users-gear"></i>
                                </div>
                                <h3>Planilla Legal SV &amp; Comisiones</h3>
                                <p>
                                    Cálculo exacto de retenciones de ley de El Salvador (ISSS, AFP, ISR por tramos) y pago de comisiones porcentuales a mecánicos por trabajo terminado.
                                </p>
                            </article>
                        </div>
                    </div>
                </section>

                <!-- SECCIÓN DTE HACIENDA -->
                <section id="dte-hacienda" class="clay-section">
                    <div class="clay-shell">
                        <div class="clay-card clay-dte-panel clay-reveal">
                            <div>
                                <span class="clay-eyebrow clay-eyebrow--emerald">
                                    <i class="fa-solid fa-shield-check" aria-hidden="true"></i> Cumplimiento Tributario
                                </span>
                                <h2 class="clay-section-title" style="text-align: start;">
                                    Facturación Electrónica DTE Lista para Usar
                                </h2>
                                <p style="color: var(--clay-ink-soft); font-size: 0.98rem; line-height: 1.65; margin: 0;">
                                    Olvídate de multas o sistemas complicados. Mecanic OS se conecta de forma directa con la API del Ministerio de Hacienda de El Salvador para firmar y validar tus DTEs en segundos.
                                </p>
                                <ul class="clay-dte-list">
                                    <li><i class="fa-solid fa-check-double" aria-hidden="true"></i> <span>Factura Electrónica (DTE-01) y Crédito Fiscal (DTE-03)</span></li>
                                    <li><i class="fa-solid fa-check-double" aria-hidden="true"></i> <span>Validación automática de NIT / DUI y Número de Registro (NRC)</span></li>
                                    <li><i class="fa-solid fa-check-double" aria-hidden="true"></i> <span>Generación automática de Código de Generación (UUID) y Sello de Recepción</span></li>
                                    <li><i class="fa-solid fa-check-double" aria-hidden="true"></i> <span>Impresión en tickets térmicos de 80mm/58mm con Código QR fiscal</span></li>
                                </ul>
                            </div>

                            <div class="clay-well clay-receipt-bay">
                                <div class="clay-receipt-paper">
                                    <div class="clay-receipt-top">
                                        <span style="font-weight: 700; font-size: 0.9rem;">
                                            <i class="fa-solid fa-receipt" style="color: var(--clay-cobalt);" aria-hidden="true"></i> Vista Previa Ticket Fiscal
                                        </span>
                                        <span class="clay-receipt-badge">MH APROBADO</span>
                                    </div>
                                    <div class="clay-receipt-body">
                                        <div style="text-align: center; color: var(--clay-ink); font-weight: 700; margin-block-end: 0.35rem;">AUTO SERVICIO EXPRESS, S.A. DE C.V.</div>
                                        <div style="text-align: center; font-size: 0.74rem;">NIT: 0614-220190-102-1 | NRC: 245100-2</div>
                                        <div style="text-align: center; font-size: 0.74rem;">DTE-03-M001P001-00001048</div>
                                        <div class="clay-receipt-divider"></div>
                                        <div class="clay-receipt-row"><span>Cambio Aceite Sintético 5W30</span><span>$ 45.00</span></div>
                                        <div class="clay-receipt-row"><span>Filtro de Aceite Original</span><span>$ 8.50</span></div>
                                        <div class="clay-receipt-row"><span>Mano de Obra Servicio</span><span>$ 15.00</span></div>
                                        <div class="clay-receipt-divider"></div>
                                        <div class="clay-receipt-total">
                                            <span>TOTAL A PAGAR:</span>
                                            <span style="color: var(--clay-cobalt);">$ 68.50</span>
                                        </div>
                                        <div class="clay-receipt-qr">
                                            <i class="fa-solid fa-qrcode" style="font-size: 2.1rem; display: block; margin-block-end: 0.3rem; color: var(--clay-ink);" aria-hidden="true"></i>
                                            Sello MH: 2026B748-APROBADO
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <!-- PLANES DE SUSCRIPCIÓN -->
                <section id="planes" class="clay-section">
                    <div class="clay-shell">
                        <div class="clay-section-head">
                            <span class="clay-eyebrow">Modalidades de Inversión</span>
                            <h2 class="clay-section-title">Elige la modalidad que mejor se adapte a tu taller</h2>
                            <p class="clay-section-sub">
                                Transparencia total sin costos ocultos. Ambos planes incluyen todas las funcionalidades del sistema y conexión directa con Hacienda.
                            </p>
                        </div>

                        <div class="clay-plans-grid">
                            <!-- Opción A: Licencia Mensual -->
                            <div class="clay-card clay-plan-card clay-reveal">
                                <div>
                                    <span class="clay-plan-tag clay-plan-tag--cobalt">OPCIÓN A</span>
                                    <h3 style="font-size: 1.55rem; font-weight: 800; margin-block: 0 0.5rem;">Licencia Mensual</h3>
                                    <p style="color: var(--clay-ink-soft); font-size: 0.93rem; margin: 0;">
                                        <em>Ideal si buscan una inversión inicial baja y flexibilidad operativa total.</em>
                                    </p>

                                    <div class="clay-well clay-price-table">
                                        <div class="clay-price-row">
                                            <div>
                                                <div style="font-weight: 700; font-size: 0.94rem;">Pago Inicial (Único)</div>
                                                <div style="color: var(--clay-ink-soft); font-size: 0.8rem;">Costo de Implementación</div>
                                            </div>
                                            <div style="text-align: end;">
                                                <span class="clay-price-figure">$100.00</span>
                                                <span class="clay-price-meta">+ IVA</span>
                                            </div>
                                        </div>
                                        <div class="clay-price-row clay-price-row--highlight-cobalt">
                                            <div>
                                                <div style="font-weight: 700; color: var(--clay-cobalt-ink); font-size: 0.94rem;">Pago Recurrente</div>
                                                <div style="color: var(--clay-ink-soft); font-size: 0.8rem;">Mensualidad (Sistema + Factura Electrónica)</div>
                                            </div>
                                            <div style="text-align: end;">
                                                <span class="clay-price-figure" style="color: var(--clay-cobalt);">$50.00</span>
                                                <span class="clay-price-meta">+ IVA / mes</span>
                                            </div>
                                        </div>
                                    </div>

                                    <ul class="clay-plan-features">
                                        <li><i class="fa-solid fa-check" style="color: var(--clay-cobalt); margin-block-start: 0.2rem;" aria-hidden="true"></i> <span>Sistema Operativo Mecanic OS completo</span></li>
                                        <li><i class="fa-solid fa-check" style="color: var(--clay-cobalt); margin-block-start: 0.2rem;" aria-hidden="true"></i> <span>Facturación Electrónica DTE (MH El Salvador)</span></li>
                                        <li><i class="fa-solid fa-check" style="color: var(--clay-cobalt); margin-block-start: 0.2rem;" aria-hidden="true"></i> <span>Recepción con Hoja de Ingreso y 21 Puntos</span></li>
                                        <li><i class="fa-solid fa-check" style="color: var(--clay-cobalt); margin-block-start: 0.2rem;" aria-hidden="true"></i> <span>Inventario, Kárdex y Control de Caja</span></li>
                                        <li><i class="fa-solid fa-check" style="color: var(--clay-cobalt); margin-block-start: 0.2rem;" aria-hidden="true"></i> <span>Soporte y Actualizaciones continuas en la nube</span></li>
                                    </ul>
                                </div>

                                <a href="#registro" data-track-cta="pricing_monthly" class="clay-btn clay-btn-secondary" style="inline-size: 100%;">
                                    Seleccionar Licencia Mensual
                                </a>
                            </div>

                            <!-- Opción B: Licencia Vitalicia (Pago Único) -->
                            <div class="clay-card clay-plan-card clay-plan-card--featured clay-reveal">
                                <div class="clay-plan-ribbon">RECOMENDADA • SÉ DUEÑO DEL SOFTWARE</div>
                                <div>
                                    <span class="clay-plan-tag clay-plan-tag--emerald">OPCIÓN B</span>
                                    <h3 style="font-size: 1.55rem; font-weight: 800; margin-block: 0 0.5rem;">Licencia Vitalicia (Pago Único)</h3>
                                    <p style="color: var(--clay-ink-soft); font-size: 0.93rem; margin: 0;">
                                        <em>La mejor opción para ser dueños de la licencia, pagando mensualmente solo el servicio de facturación y nube.</em>
                                    </p>

                                    <div class="clay-well clay-price-table">
                                        <div class="clay-price-row">
                                            <div>
                                                <div style="font-weight: 700; font-size: 0.94rem;">Pago Inicial (Pago Único)</div>
                                                <div style="color: var(--clay-ink-soft); font-size: 0.8rem;">Costo de Licencia e Implementación</div>
                                            </div>
                                            <div style="text-align: end;">
                                                <span class="clay-price-figure" style="color: var(--clay-emerald);">$600.00</span>
                                                <span class="clay-price-meta">+ IVA</span>
                                            </div>
                                        </div>
                                        <div class="clay-price-row clay-price-row--highlight-emerald">
                                            <div>
                                                <div style="font-weight: 700; color: var(--clay-emerald-ink); font-size: 0.94rem;">Pago Recurrente Mínimo</div>
                                                <div style="color: var(--clay-ink-soft); font-size: 0.8rem;">Mantenimiento Mensual (Factura Electrónica + Cloud)</div>
                                            </div>
                                            <div style="text-align: end;">
                                                <span class="clay-price-figure" style="color: var(--clay-teal);">$19.99</span>
                                                <span class="clay-price-meta">+ IVA / mes</span>
                                            </div>
                                        </div>
                                    </div>

                                    <ul class="clay-plan-features">
                                        <li><i class="fa-solid fa-check-double" style="color: var(--clay-emerald); margin-block-start: 0.2rem;" aria-hidden="true"></i> <span><strong>Propiedad permanente</strong> de la licencia del software</span></li>
                                        <li><i class="fa-solid fa-check-double" style="color: var(--clay-emerald); margin-block-start: 0.2rem;" aria-hidden="true"></i> <span><strong>Ahorro masivo recurrente</strong> ($19.99/mes vs $50/mes)</span></li>
                                        <li><i class="fa-solid fa-check-double" style="color: var(--clay-emerald); margin-block-start: 0.2rem;" aria-hidden="true"></i> <span>Servidor en la Nube y Base de Datos Firebase incluida</span></li>
                                        <li><i class="fa-solid fa-check-double" style="color: var(--clay-emerald); margin-block-start: 0.2rem;" aria-hidden="true"></i> <span>Conexión Directa con Ministerio de Hacienda (DTE ilimitados)</span></li>
                                        <li><i class="fa-solid fa-check-double" style="color: var(--clay-emerald); margin-block-start: 0.2rem;" aria-hidden="true"></i> <span>Todos los módulos: Taller, Nómina, Kárdex, BI y Caja</span></li>
                                    </ul>
                                </div>

                                <a href="#registro" data-track-cta="pricing_lifetime" class="clay-btn clay-btn-emerald" style="inline-size: 100%;">
                                    <i class="fa-solid fa-rocket" aria-hidden="true"></i> Adquirir Licencia Vitalicia
                                </a>
                            </div>
                        </div>
                    </div>
                </section>

                <!-- CALL TO ACTION FINAL -->
                <section class="clay-section">
                    <div class="clay-shell">
                        <div class="clay-card clay-cta-box clay-reveal">
                            <h2 class="clay-section-title">Transforma la gestión de tu taller hoy mismo</h2>
                            <p>
                                Únete a los talleres mecánicos que ya modernizaron su operación, ahorran horas en trámites de Hacienda y aumentaron su rentabilidad con Mecanic OS.
                            </p>
                            <div>
                                <a href="#registro" data-track-cta="register_cta" class="clay-btn clay-btn-primary clay-btn-lg">
                                    <i class="fa-solid fa-rocket" aria-hidden="true"></i> Registrar Mi Taller Ahora
                                </a>
                            </div>
                        </div>
                    </div>
                </section>
            </main>

            <!-- FOOTER -->
            <footer class="clay-footer">
                <div class="clay-shell clay-footer-row">
                    <div class="clay-brand" style="font-size: 1.15rem;">
                        <span class="clay-brand-mark" style="inline-size: 32px; block-size: 32px; font-size: 0.9rem;" aria-hidden="true">
                            <i class="fa-solid fa-gears"></i>
                        </span>
                        <span>Mecanic OS</span>
                    </div>
                    <div>
                        © ${new Date().getFullYear()} Mecanic OS. Todos los derechos reservados. Desarrollado para El Salvador.
                    </div>
                    <div class="clay-footer-links">
                        <a href="#terminos-condiciones" class="clay-footer-chip">
                            <i class="fa-solid fa-file-contract" aria-hidden="true"></i> Términos y Condiciones
                        </a>
                        <a href="#terminos-condiciones" class="clay-footer-chip">
                            <i class="fa-solid fa-shield-halved" aria-hidden="true"></i> Política de Privacidad
                        </a>
                    </div>
                </div>
            </footer>
        </div>
    `;

    // Delegación de eventos para tracking de clics en la Landing Page
    const landingWrapper = container.querySelector('.landing-page-wrapper');
    if (landingWrapper) {
        landingWrapper.addEventListener('click', (ev) => {
            const trackTarget = ev.target.closest('[data-track-cta]');
            const ds = window.dataService || (typeof dataService !== 'undefined' ? dataService : null);
            if (trackTarget && ds && ds.saas && typeof ds.saas.logAnalyticsEvent === 'function') {
                const targetKey = trackTarget.getAttribute('data-track-cta');
                const labelText = trackTarget.textContent.trim().replace(/\s+/g, ' ');
                ds.saas.logAnalyticsEvent('cta_click', {
                    target: targetKey,
                    label: labelText
                });
            }
        });
    }

    // Botón de desconexión si ya está logueado en la landing
    const resetBtn = document.getElementById('btn-landing-reset');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (confirm("¿Seguro que deseas desconectar este taller? Se eliminarán los datos locales de esta PC y volverás al estado de Invitado.")) {
                db.saas_state = {
                    status: 'guest',
                    workshopData: null,
                    termsSigned: false,
                    signatureName: '',
                    signedAt: null
                };
                db.config_taller = null;
                db.solicitudes_registro = [];
                db.saas_payments = [];
                saveDatabase(db);
                setActiveUser(null);

                // Clear workshop session state to prevent auto-login loops
                localStorage.removeItem('mecanic_os_workshop_uid');
                if (typeof firebase !== 'undefined') {
                    firebase.auth().signOut().catch(() => {});
                }

                showToast("Taller desconectado con éxito", "info");
                window.location.hash = 'landing';
                if (typeof handleRouting === 'function') handleRouting();
            }
        });
    }
}
