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
- **Backup and restore**: save all data to a file and load it again
- **Automatic updates**: new versions are downloaded from GitHub releases when the computer is online

## Where your data is kept

Everything is stored in an SQLite database on disk, and each bill is written as soon as you save it. On Windows the database is in `%APPDATA%\offline-billing-system`. Uninstalling the app does not delete it.

The data is only on that computer, so make a backup regularly from **Settings** and keep a copy somewhere else, such as a USB drive.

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
npm test
```

## Building the installer

```bash
npm run build:win
```

The installer and the portable version are created in the `dist` folder. See [BUILD_INSTRUCTIONS.md](BUILD_INSTRUCTIONS.md) for more. Pushing a tag such as `v1.2.0` runs the tests, then builds and publishes a release on GitHub.

## License

ISC
