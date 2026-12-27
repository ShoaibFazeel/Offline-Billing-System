---
name: Offline Billing
description: Frosted glass look of the whole app
colors:
  ink: "#1f1a16"
  ink-soft: "#54493e"
  teal: "#0f766e"
  teal-deep: "#134e4a"
  room: "#b3a391"
  glass: "rgba(236, 229, 219, 0.84)"
  card: "rgba(255, 255, 255, 0.5)"
  white: "#ffffff"
  paper: "#f6f1ea"
  sand: "#efe9e1"
  red: "#b91c1c"
typography:
  headline:
    fontFamily: "Figtree, Segoe UI, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
  title:
    fontFamily: "Figtree, Segoe UI, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
  body:
    fontFamily: "Figtree, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
rounded:
  card: "20px"
  panel: "28px"
  pill: "9999px"
spacing:
  gap: "16px"
  card: "20px"
components:
  pill-dark:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.pill}"
    padding: "10px 20px"
  pill-light:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "10px 20px"
  glass-card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    padding: "{spacing.card}"
---

# Design System: Offline Billing

## Overview

**Creative North Star: "The quiet room behind glass"**

A blurred, warm room lies behind two frosted panels: the side menu and the page. Everything the user needs is on lighter cards inside the page panel. Every screen uses this look. The login, lock and new-password screens have one panel of their own, and the bill designer covers the whole window in the same colors, without glass, so that the bill stays in focus.

## Colors

Warm neutrals with one accent, in a light and a dark theme. Every user chooses their own under My Profile. The values of both are at the top of `src/index.css`, and screens use them by name: `ink`, `main` with `on-main`, `surface`, `accent`, `danger`, `warn`. The colors below are those of the light theme.

- **Ink** (#1f1a16): text, main buttons, chart bars of past days.
- **Soft ink** (#54493e): labels and secondary text.
- **Teal** (#0f766e to #134e4a): the only accent. The low stock tile, stock bars, today in the chart, focus, what is highlighted in a list, and what is good or free.
- **Paper** (#f6f1ea): windows, dropdowns and the designer, which must hide what is behind them. **Sand** (#efe9e1): hovered light buttons.
- **Room** (#b3a391): shown while the background picture is not there.
- Red is only for errors, deleting, cancelled bills and products that are out of stock, always with words. Amber is only for things to notice, such as a non-filer.

**Dark theme**: near-black panels in front of a warm brown glow, with cream text. Copper (#d9975f) is the accent and also the color of main buttons and the current page, with dark text on it. The page of a bill in the designer stays white, because it shows the paper.

## Typography

Figtree for everything, bundled in `src/assets/fonts` because the app works offline. Amounts and counts use tabular numbers, and amounts always show the paisa. Only the chart shortens them, with the full amount in the tooltip.

## Layout

The side menu, then the page, whose content is at most 1400px wide. A page has a title with its figures or main button on the right, then cards with 16px between them. Tables scroll sideways inside their card when the window is narrow. Cards that a role may not see are left out, and the rest fills the row.

## Elevation & Depth

Depth comes from translucency: room, then glass (84% opaque), then a white card at 50%. Only panels, windows and dropdowns have a shadow. Cards have a thin white border and none.

The room picture is blurred already, so the glass has no `backdrop-filter`: that makes the side menu stutter while it moves.

## Motion

Short and calm: 150 to 300ms, easing out. The side menu changes only its width while its labels fade, and its icons stay in place. Windows rise a little, pages and lists fade in (`.appear`). All of it is off for people who turned animations off in Windows.

## Shapes

28px for panels and windows, 20px for cards, 16px for boxes in a card and hovered rows, 12px for fields, full pills for buttons.

## Components

The classes are in `src/index.css`, the React parts in `src/components/PageParts.js`, `RecordPage.js` and `FormFields.js`.

- **Page**: `PageLayout`, `PageHeader`, `CardHeader`, `EmptyState`. Figures beside the title are `HeaderFigure`.
- **Surfaces**: panel (`.glass` on `.room`), card (`.glass-card`), box in a card (`.tile`), window (`.dialog` in `.overlay`, with `DialogHeader`), dropdown (`.menu` with `.menu-item`).
- **Scroll areas**: `.scroll-fade`, so that content fades at the edge instead of being cut. The page has it, so a window opened from a page goes inside `PageWindow`, or it would fade too.
- **Questions**: `askToConfirm` from `src/services/confirm.js`, which shows `ConfirmDialog` and resolves to true or false.
- **Buttons**: `.pill-dark` for the main action, `.pill-light` for others, `.pill-danger` to confirm deleting. In rows and small places `.chip`, `.chip-red`, `.chip-dark` and `.chip-danger`. `.icon-button` for icons alone, with a title. `.text-link` for links in text.
- **Fields**: `.field` with `.field-label` above it.
- **Dates**: `DateInput`, a field with our own calendar. Never a plain `type="date"` field.
- **Badges**: `.badge`, `.badge-teal`, `.badge-amber`, `.badge-red`. Shortcuts are `.key`.
- **Tables**: `.data-table` inside `.table-scroll`, with `TableHead`. The table reaches 12px outside the text of its card, so that a hovered row is a rounded box with space around its content and its buttons.
- **Stripes** (`.stripes`): today's bar in the chart.

## Do's and Don'ts

### Do:

- **Do** keep text on the glass in ink or soft ink, so that it stays readable over dark parts of the room.
- **Do** keep one `.pill-dark` button in a card or window.
- **Do** use the classes and parts above before writing new styles.

### Don't:

- **Don't** add another accent color, or a color for each page or report.
- **Don't** write fixed colors such as `bg-white` or `text-teal-700`. They stay the same in the dark theme.
- **Don't** use `window.confirm` or `alert`.
- **Don't** use emoji as icons. Use `Icon`.
- **Don't** put a `.glass` panel inside another one.
- **Don't** load pictures or fonts from the internet.
