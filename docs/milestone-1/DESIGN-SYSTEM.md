# Design and implementation

## Visual direction

Keep the interface calm, practical, and easy to scan. Emerald identifies the main action and positive financial information. Zinc neutrals form the page, cards, and text. Use clear spacing and simple rounded surfaces; avoid decoration that competes with amounts or trip names.

## User flow

1. The home screen lists trips or presents an empty state.
2. The user creates a trip with a title, currency, and member names.
3. The user opens a trip, records expenses, and chooses an equal, exact, or percentage split.
4. The trip dashboard shows expenses, balances, and minimum-transfer settlement suggestions.
5. The user can set one trip active and open its expense form from the persistent HUD.

## Layout and interaction rules

- Use a mobile-first layout. Stack cards and form fields on narrow screens; use columns only when there is room to preserve readable labels and values.
- Keep the primary action easy to find and avoid placing competing primary buttons together.
- Use consistent rounded corners: approximately `rounded-xl` for controls and `rounded-2xl` for cards.
- Provide visible keyboard focus, meaningful control labels, and practical touch targets. Do not rely on placeholder text as a field label.
- Make disabled and loading states obvious. Preserve entered form values when showing a validation error.
- Keep trip currency visible with trip totals. Currency conversion is not part of this milestone.
- In balance and settlement views, make who owes or receives money explicit in words, alongside the amount.


## Front-end architecture

- `app/layout.js` owns the root layout and mounts `TripProvider`.
- `context/TripContext.js` is the shared state boundary. It loads trip summaries, exposes mutation actions, and refreshes context after local-storage changes.
- `lib/trip-storage.js` owns serialization, validation, IDs, trip/expense CRUD, and active-trip updates.
- App routes render screens; form/list components invoke context actions rather than accessing storage themselves.
- `lib/settlements.js` remains a pure calculation module for balances and recommended transfers.

```text
RootLayout
└── TripProvider (React Context)
    └── ActiveTripHUD
        â”œ── HomePage
        └── TripPage
            â”œ── AddExpenseForm
            â”œ── ExpenseList
            â”œ── BalancesView
            └── SettleUpView
```
## Colors

| Role | Token / value | Use |
| --- | --- | --- |
| Primary | Emerald 600 `#059669` | Main buttons, selected controls, links, and key actions. |
| Primary hover | Emerald 700 `#047857` | Hover and pressed states for primary actions. |
| Secondary | Zinc 100 `#f4f4f5` | Quiet buttons, tab rails, chips, and secondary control backgrounds. |
| Background | Zinc 50 `#fafafa` | Main application canvas. |
| Surface | White `#ffffff` | Cards, forms, menus, and modal surfaces. |
| Text | Zinc 900 `#18181b` | Headings, important values, and primary labels. |
| Muted text | Zinc 500 `#71717a` | Supporting copy, metadata, dates, and hints. |
| Border | Zinc 200 `#e4e4e7` | Card edges, input outlines, and separators. |
| Accent | Emerald 50 `#ecfdf5` / Emerald 100 `#d1fae5` | Active-trip emphasis and low-intensity positive highlights. |
| Success | Emerald 700 `#047857` on Emerald 50 `#ecfdf5` | Valid split totals, confirmation, and favorable balance states. Pair color with a label or icon. |
| Error | Rose 700 `#be123c` on Rose 50 `#fff1f2` | Validation and action errors. Keep the message close to the affected field or form. |


## Typography

- **Font family:** Use the system sans-serif stack (`ui-sans-serif, system-ui, sans-serif`). This keeps text readable and avoids loading an external font.
- **Headings:** Use Zinc 900 with semibold or bold weight. Page titles are typically 2xlâ€“3xl; card and section headings are lgâ€“xl. Keep headings short and descriptive.
- **Body:** Use 14â€“16px regular text with comfortable line height. Use Zinc 700â€“900 for instructions and content; reserve Zinc 500 for secondary details.
- **Buttons:** Use 14px semibold text. Keep labels action-led and concise, such as “Create trip” and “Save expense.”
- **Small text:** Use 12â€“13px for dates, currency codes, metadata, and helper text. Do not use small text for essential instructions or error messages.
- **Amounts:** Use the same clear sans-serif face and semibold weight for totals and balances. Keep the currency code or symbol beside the amount and show financial values to two decimal places where appropriate.


## Reusable UI components
1. **Page shell and content container** — Center content with a readable maximum width, consistent horizontal padding, and enough bottom space for the active-trip bar on small screens.
2. **Page header** — Holds the page title, short supporting text, and one primary action when the screen has a clear main task.
3. **Primary button** — Emerald filled button for the main action on a screen. Include hover, keyboard focus, disabled, and loading states.
4. **Secondary button** — White or Zinc 100 button with a Zinc 200 border for supporting actions such as adding a member or navigating back.
5. **Text field and select** — Full-width white controls with a Zinc 200 border, rounded corners, clear labels, and emerald focus treatment. Keep validation text adjacent to the relevant field.
6. **Card** — White surface with a subtle Zinc 200 border, rounded corners, and restrained shadow. Use for trip summaries, expense rows, and grouped form sections.
7. **Trip summary card** — Shows the trip title, member count, currency, and total spent. Make the whole card easy to identify and open; show the active trip with an emerald-tinted indicator.
8. **Member chip** — Compact neutral pill for a member name. Use consistently in trip summaries and member lists.
9. **Tabs** — A compact Zinc 100 rail with a white elevated selected tab. Milestone 1 trip tabs are Expenses, Balances, and Settle Up. Selected state must be visible to keyboard and screen-reader users.
10. **Expense row/card** — Shows description, payer, date, total, and split information. Keep the total prominent and allow details to wrap on narrow screens.
11. **Split mode selector** — Segmented control for Equal, Exact, and Percentage. Show a clear selected state and keep the selection usable on mobile.
12. **Inline status/message** — Presents loading, validation, success, or recoverable error feedback near the relevant content. Use text and, where helpful, an icon as well as color.
13. **Empty state** — Brief explanation and a useful next action, such as creating the first trip or adding the first expense. Keep the wording specific to the current screen.
14. **Active-trip HUD** — A persistent compact bar on mobile that identifies the active trip and total, links to its detail, and offers a quick-add action where applicable. It must not cover page content.
15. **Modal/dialog** — For focused tasks such as creating a trip or adding an expense. Provide a clear title, close/cancel affordance, labelled controls, and a visible submit state.


## Persistence model

Storage key: `trekledger:trips` (kept stable so existing browser data survives the TallyGo rebrand)

```js
{
  _id: "browser-generated-id",
  title: "Coastal Weekend",
  currency: "INR",
  members: ["Asha", "Ravi"],
  isActive: false,
  createdAt: "ISO-8601 timestamp",
  expenses: [
    {
      _id: "browser-generated-id",
      tripId: "browser-generated-id",
      description: "Dinner",
      totalAmount: 1200,
      paidBy: "Asha",
      splitType: "EQUAL",
      splits: [{ member: "Asha", amountOwed: 600, percentage: 50 }],
      date: "ISO-8601 timestamp"
    }
  ]
}
```

The Context exposes `trips`, `activeTrip`, `loadingTrips`, `error`, `refreshTrips`, `getTrip`, `createTrip`, `createExpense`, `deleteExpense`, and `setTripActive`. Context is a UI state boundary only; the storage module remains responsible for persistence and validation.

## Interface rules

- Keep the dashboard simple: one primary create-trip action, visible trip summaries, and an empty state.
- On the trip screen, keep the trip title, member list, total, and active toggle above the Expenses / Balances / Settle Up tabs.
- Keep “Add Expense” prominent on mobile and available from the active-trip HUD.
- Use the existing emerald accent and neutral surfaces for consistent feedback.
- Show validation errors next to the relevant form and preserve user-entered values after a rejected submission.

## Screenshot and wireframe evidence

- [Dashboard wireframe](./wireframes/dashboard.svg) — trip list and create action.
- [Trip detail wireframe](./wireframes/trip-detail.svg) — summary, tabs, expenses, and quick add.
- [Empty dashboard screenshot](./screenshots/dashboard-empty.png)
- [Populated dashboard screenshot](./screenshots/dashboard-populated.png)
- [Trip detail screenshot](./screenshots/trip-detail-populated.png)
- [Add expense form screenshot](./screenshots/add-expense-form.png)
- [Active-trip Context screenshot](./screenshots/active-trip-context.png)
- [Mobile dashboard screenshot](./screenshots/dashboard-mobile.png)

## Acceptance criteria

- Creating a trip persists it across page reloads in the same browser.
- Creating and deleting an expense updates totals, balances, and settlement recommendations.
- Activating one trip deactivates any other trip.
- All screens use React Context for shared trip state and mutations.
- No MongoDB dependency, API persistence route, or environment variable is required.
- Production build completes without errors.

