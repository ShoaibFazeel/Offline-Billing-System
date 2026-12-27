# Offline Billing and Inventory Management

A desktop app for wholesalers and distributors to manage stock and clients, make bills and print invoices. It works fully offline: all data stays on your own computer.

## Features

- **Inventory**: products with company, pack size, batch and code numbers, sale and purchase price, and limited or unlimited stock
- **Clients, field officers and salesmen**: contact details, and tax filer status for clients
- **Bills**: discounts, extra discounts and free bonus items, with stock kept up to date
- **Client prices**: fills in the price and discount a client was last given for a product
- **Bulk billing**: make many bills together and save them in one go
- **Bill history**: search, view, edit and cancel bills. A cancelled bill stays in the history and its invoice number is never used again
- **Reports**: daily sales with profit, and sales by item and by company
- **PDF invoices and reports**: download or print
- **Bill designer**: change the layout of bills and reports, for normal and thermal printers
- **Dashboard**: start a bill, see low stock and the last invoices. Admins also see sales of today and the last 7 days, and can allow this for a role with **Sales on the dashboard**
- **Users and roles**: create your own roles, choose what each one can see and change, and give every person their own login
- **Light and dark theme**: every user chooses their own under **My Profile**, and the app changes to it when they log in
- **Backup and restore**: save all data to a file and load it again
- **Automatic updates**: new versions are downloaded from GitHub releases when the computer is online

## Where your data is kept

Everything is stored in an SQLite database on disk, and each bill is written as soon as you save it. On Windows the database is in `%APPDATA%\offline-billing-system`. Uninstalling the app does not delete it.

The data is only on that computer, so make a backup regularly from **Settings** and keep a copy somewhere else, such as a USB drive.

The app also saves a backup by itself each time before data is imported or cleared, and keeps the newest 20 in the `backups` folder next to the database. Open it with **Settings > Backup & Restore > Open Backup Folder**. This does not replace your own copy on another drive.

The database file is not encrypted. Protect the Windows account with a password, so that others cannot open the file.

## Users and roles

The app asks for a login each time it opens. A new installation has an **Admin** account with the username `admin` and password `admin`, and asks for a new password the first time it is used. When you update from version 1.1.2 or older, the admin login you had set up for Settings is kept.

An admin creates roles under **Settings > Manage Roles**. For each area, such as bills, inventory or reports, the role gets no access, read-only, or read and write. Then add users to the role: they choose their own password at their first login, and again after an admin resets it.

After 5 wrong passwords the login waits, longer each time. The app locks after 15 minutes without use, and keeps a half-made bill open behind the lock. Under **Settings > Activity**, admins see who created, changed or cancelled bills, and other changes. Lowering a saved bill needs the **Cancel invoices** permission.

Users change their own username, password and theme under **My Profile**. A backup does not include users and roles, so add them again when you move to another computer.

## Bill design

Tech Admin can change how each PDF looks under **Settings > Bill Design**: the bill and every kind of report. Each has a design for a normal printer and one for a thermal printer, and you choose which of the two is used. They start with a default template, which you can always go back to.

- **Page**: any width and length. Thermal paper can also be continuous, so that the page is as long as the bill.
- **Things on the page**: texts, values such as the client name, lines, boxes and a logo. Drag them, move them with the arrow keys, and resize them with the mouse or by typing a size.
- **Where they show**: on the first page only, on every page, or on the last page only.
- **Item table**: choose the columns, their order, width and heading, and how many rows a page may have at most. A column can also show several values, such as the product name with its company and pack size below it.
- **Empty page**: start without the template and add only what you need, including the item table.

When the totals don't fit under the last item, that item moves to the next page with them, so a page never has only totals.

**Export designs** saves all designs to a file, which you can import on another computer. A backup does not include them.

## Development

You need [Node.js](https://nodejs.org) 22 or later.

```bash
git clone https://github.com/ShoaibFazeel/Offline-Billing-System.git
cd Offline-Billing-System
npm install
npm run dev
```

The development version uses the same data folder as the installed app. To try things out without touching real data, give it another folder:

```bash
npm run dev -- --user-data-dir=C:\temp\billing-test
```

Run the tests with:

```bash
npm test          # rules and calculations
npm run test:e2e  # the real app, with its own empty data folder
```

[AGENTS.md](AGENTS.md) lists everything a new feature needs, for AI tools and for people.

## Building the installer

```bash
npm run build:win
```

The installer and the portable version are created in the `dist` folder. See [BUILD_INSTRUCTIONS.md](BUILD_INSTRUCTIONS.md) for more. Pushing a tag such as `v1.2.0` runs the tests, then builds and publishes a release on GitHub.

## License

ISC
