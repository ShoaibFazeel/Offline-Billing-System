# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Billing staff at a wholesaler, at a desk, who make bills all day and come back to the dashboard between them. Owners, managers and a Tech Admin use the same app with roles that decide what each person sees.

## Product Purpose

Makes invoices and keeps the stock, clients, field officers and salesmen of a wholesale business on one Windows computer, without the internet. Success is a correct bill made quickly, and stock that is reordered in time.

## Positioning

Everything is in one database file on the business's own computer. It works with no internet connection at all.

## Operating Context

- An Electron desktop window, with a mouse and keyboard, used by several people who log in one after another
- The screen locks after 15 minutes without use
- Printed PDF invoices and reports

## Capabilities and Constraints

- No online services, and no code or fonts from the internet. Fonts must be part of the app.
- A strict Content-Security-Policy in `index.html`
- Every feature has a permission. New ones are off for all roles except Admin and Tech Admin.
- The dashboard helps first with: starting a new bill, seeing what needs reordering, and seeing today's sales
- Amounts are in PKR and always show the paisa
- Terms: bill, invoice, client, field officer, salesman, bonus, low stock

## Brand Commitments

- The login page shows the name of the business from Settings. "Offline Billing" is the name of the product.
- The login page and dashboard get a new visual identity. All other pages keep their look for now.

## Evidence on Hand

No logo, photos, testimonials or usage figures. Do not invent any.

## Product Principles

1. Making the next bill is never more than one click away.
2. A screen only shows what the role may see.
3. Short, simple English.
4. Show what needs action before what is only good to know.
