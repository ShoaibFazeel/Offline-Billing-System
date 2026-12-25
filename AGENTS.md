# Instructions for AI tools

Read this before you change anything. It says how the app is built, what every new feature must include, and how to test it. `README.md` describes the app for users.

## The app

An offline billing and inventory app for wholesalers: Electron, React 18, SQLite (better-sqlite3), Tailwind. One computer, one database file, several users with roles.

| Part | Where | What it does |
| --- | --- | --- |
| Backend | `main.js`, `services/` | Reads and writes the database, checks every permission and value |
| Bridge | `preload.js` | Offers the backend actions to the screens as `window.api` |
| Screens | `src/` | React. Never trusted: a screen only hides what the backend also refuses |
| PDFs | `src/printing/` | Layout, designs and data of bills and reports |
| Tests | `tests/`, `tests/e2e/` | Rules without the app, and the real app |

Important files:

- `services/permissions.cjs`: every permission a role can have
- `services/accessRules.cjs`: who may call each backend action
- `services/Accounts.cjs`: logins, users, roles, lock
- `services/Database.cjs`: opens the database, its tables, and the helpers for queries
- `services/BillStore.cjs`: bills, stock and invoice numbers
- `services/RecordStore.cjs`: products, clients, field officers and salesmen
- `services/SettingsStore.cjs`: company details, app settings and saved designs
- `services/billRules.cjs`: totals and checks of a bill, shared by the backend and the screens
- `services/RecordImporter.cjs`: import and restore
- `src/services/access.js`: which permission each page needs
- `src/services/DataService.js`: loads and caches lists for the screens
- `src/services/billItems.js`, `src/services/reportData.js`: calculations of the bill screens and the reports, without React
- `src/components/PageParts.js`, `src/components/RecordPage.js`, `src/components/BillParts.js`: the parts that screens are built from
- `src/components/dashboard/`: the cards of the dashboard
- `DESIGN.md`: the look of every screen, and the classes and parts to build new ones from

## Rules that must stay true

1. **A new feature is off for everyone except Admin and Tech Admin.** Give it its own permission. Roles that already exist then have no access until an admin allows it under Settings > Manage Roles. Never give existing roles access in code or in a migration, unless the user asks for it.
2. **The backend decides.** Every action has an access rule, and checks its values itself. Hiding a button is not protection.
3. **Purchase prices and profit** are only for users with the `profit` permission. Pass results with products or bills through `forCurrentUser` in `main.js`.
4. **Never lose data.** Anything that replaces or deletes many records goes through `replaceData` in `main.js`, which saves a backup first and changes all or nothing.
5. **Bills**: the backend calculates totals. Invoice numbers are never used twice. Bills are cancelled, not deleted. Lowering a saved bill needs `cancelInvoices`. Stock changes only inside `BillStore.cjs`.
6. **Money** is rounded with `roundMoney`, and always shown and printed with the paisa.
7. **Old databases must open.** Add new columns with a default in the schema code. Never rename or drop a column.
8. **The app works offline.** No online services, and no code or fonts from the internet. The security policy in `index.html` blocks them.

## Adding a feature

Work through this list. Leave out only the steps that don't apply. The example is a new "Expenses" page.

1. **Permission**, in `services/permissions.cjs`: add a line to `PERMISSIONS`.
   ```js
   { key: "expenses", group: "Records", label: "Expenses", levels: ["none", "read", "write"], description: "Write: add, edit and delete expenses" },
   ```
   - `levels` starts with `"none"`. That makes it off for every role, while Admin and Tech Admin always have everything.
   - The role form shows it by itself. Nothing else is needed there.
   - Use `requires` when it makes no sense without another permission. That one must come earlier in the list.
   - Use an existing permission only when the change is a small part of that feature. A setting that no role should ever get uses the `"admin"` or `"techAdmin"` rule and has no permission.
2. **Access rules**, in `services/accessRules.cjs`: one line for each action, such as `"get-expenses": [["expenses", "read"]]` and `"add-expense": write("expenses")`.
3. **Table**, in `createSchema` in `services/Database.cjs`, with `CREATE TABLE IF NOT EXISTS`.
4. **Actions**, in `main.js` with `handle("add-expense", ...)`. Never use `ipcMain` directly.
   - Check the values, and throw an `Error` with a message that a user understands.
   - Always pass values with `?`. Never put them into the SQL text.
   - Use `activity.record(...)` for changes to money, stock, access or data, and for every delete.
   - Larger logic goes into its own `.cjs` file directly in `services/`. Subfolders are not packed into the installer.
5. **Bridge**, in `preload.js`: one method for each action.
6. **Page**: create it in `src/components/`, then
   - add its path, permission and level to `PAGE_ACCESS` in `src/services/access.js`
   - add the `<Route>` inside `<Page path>`, and a `<NavLink>`, in `src/App.js`
   - use `can("expenses", "write")` from `useSession` to show buttons and allow keyboard shortcuts
   - link to other pages with `PermittedLink`
7. **Settings tab** instead of a page: create it in `src/components/settings/`, add it to `tabs` in `src/components/Settings.js` with `allowed`, and its permission to `hasSettingsAccess` in `src/services/access.js`.
8. **Backup**: a new table goes into `KINDS` in `services/RecordImporter.cjs`, and into `EXPORTS`, `IMPORT_CHANNELS` and `CLEAR_CHANNELS` in `main.js`. Backups made before the feature must still import. Its export, import and clear buttons come from one line in `src/components/settings/recordKinds.js`.
9. **PDFs**: new values or columns go into `src/printing/documentTypes.js` and `src/printing/documentData.js`, so that the bill designer offers them. Saved designs must keep working.
10. **Tests**: see below. Always add
    - a line for the permission in `OPENS` in `tests/e2e/access.test.cjs`
    - a test in `tests/e2e/` that uses every new action, and the page as a user would
    - a test in `tests/` for calculations and rules
11. **README**: one line when users will notice the feature.

Changing a feature that exists? Look for the same steps: a new action still needs its rule, bridge method and test.

## Tests

```bash
npm test          # rules and calculations, about 15 seconds
npm run test:e2e  # builds the screens, then tests the real app in its own empty data folder
npm run test:all  # both
```

- Run `npm run test:all` before you say that a change is finished, and report failures as they are.
- `tests/appStructure.test.cjs` fails when a step above was forgotten: an action without a rule or test, a page without protection, a table that is not in the backup.
- When a test fails, find out whether the app or the test is wrong. Don't weaken or remove a test to make it pass.
- `tests/e2e/app.cjs` opens the app. Pictures of failed tests are in the `failures` folder next to it.
- Wait for something to appear on the screen, not for a fixed time.

## Never touch real data

The user's real bills are in `%APPDATA%\offline-billing-system`. `npm run dev` and `npm start` use that folder too. To try something out, always give another folder:

```bash
npm run dev -- --user-data-dir=C:\temp\billing-test
```

## Code style

- JavaScript without TypeScript. No semicolons, double quotes, two spaces.
- Backend files end in `.cjs` and use `require`. Files in `src/` use `import`.
- Simple, readable code with clear names. Short comments that explain why, not what.
- Colors by name (`bg-surface`, `text-ink`, `bg-main`), never fixed ones, so that both themes work. Ask questions with `askToConfirm`, never `window.confirm`.
- Reuse what is there first: `PageParts`, `RecordPage`, `Icon`, `ConfirmDialog`, `FormFields`, `DateInput`, `SearchPicker`, `HiddenAmount`, `useLazyData`, `useRunOnce` and `useUnsavedChanges`.
- Call `dataService.markChanged("products")` with the kinds that changed, `markBillsChanged()` or `clearAllCache()` after a change, or screens keep showing old data.
- Texts in the app are short, simple English. Dates go through `configService`, and amounts through `formatMoney`.
- Don't add a package when a few lines do the job.

## Git

- Commit or push only when the user asks.
- Never add an AI as author or co-author, and no "Generated with" lines, in commits or pull requests.
- Keep passwords, data files and backups out of the repository.
