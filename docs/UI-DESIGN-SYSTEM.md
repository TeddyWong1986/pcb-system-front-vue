# PCB Lead Intelligence System — UI Design System

Version: 0.1.0. Frontend-only implementation. No Java backend, no Python collector, no database changes. All data comes from an explicitly-marked development Mock Adapter until the real API (see `../docs/API-SPEC.md`) is available.

## 1. Color tokens

| Token | Value | Usage |
|---|---|---|
| `--pcb-primary` | `#2563EB` | Primary Blue — buttons, links, active states |
| `--pcb-navy` | `#172554` | Dark Navy — headings accents |
| `--pcb-sidebar-bg` | `#111827` | Sidebar background |
| `--pcb-bg` | `#F5F7FB` | App background |
| `--pcb-card-bg` | `#FFFFFF` | Card background, radius 8px |
| `--pcb-border` | `#E5E7EB` | Borders and dividers |
| `--pcb-text` | `#111827` | Main text |
| `--pcb-text-secondary` | `#6B7280` | Secondary text |
| `--pcb-success` | `#16A34A` | Success |
| `--pcb-warning` | `#F59E0B` | Warning |
| `--pcb-danger` | `#DC2626` | Danger |
| `--pcb-info` | `#3B82F6` | Info |

Customer grades: A = green, B = blue, C = orange, D = gray, UNKNOWN = gray outline.

## 2. Typography & spacing

- Font stack: Inter, "Helvetica Neue", Arial, "PingFang SC", "Microsoft YaHei", sans-serif.
- Page title 18px/600; card title 15px/600; body 14px; table 13.5px; secondary 12.5px.
- Layout paddings: page 16px, card 16-20px, grid gaps 16px.
- Cards: white, 1px `#E5E7EB` border, radius 8px, subtle shadow (`--pcb-shadow`).

## 3. Layout

- Fixed left sidebar 240px (collapsed 64px), dark `#111827`, logo on top, 2-level menu, Lucide icons, active highlight, page state kept alive on switch.
- Fixed top header 56px: collapse trigger, breadcrumb, global search, notifications, quick actions, language switch, user avatar + settings entry.
- Main content on `#F5F7FB`, white cards, no horizontal overflow at 1440/1366/1280px; sidebar auto-collapses below 1024px.
- Global Development-Mode banner is shown whenever the Mock Adapter is active.

## 4. Interaction rules

- Every button performs a real action (open dialog, call API, navigate, download).
- Destructive actions (Delete / Archive / Cancel / Merge) require a confirmation dialog.
- All tables: server-style pagination via `useTable`, Loading / Empty / Error states with retry.
- All forms: Element Plus validation rules before submit.
- Export buttons produce a real CSV download (Excel-compatible, UTF-8 BOM) from the current filtered dataset.

## 5. Demo data policy

- Mock responses are centrally managed in `src/mock/` and clearly flagged; a persistent "Development Mode — Demo Data" banner is displayed.
- Delivered-email metrics are shown as `N/A` because no reliable delivery events exist in the demo dataset (SMTP accept ≠ delivered).
- Global Search results in mock mode are labeled as a demo dataset; real data sources display `NOT_CONFIGURED`.
- No fabricated "real customers", no fake delivery/open statistics, no invented PCB cost formulas (Quotation module is record-keeping only, V1).
