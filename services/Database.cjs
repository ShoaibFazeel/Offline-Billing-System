const Database = require("better-sqlite3")

/** Create all tables and indexes, and add columns that older databases don't have yet */
function createSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      _id TEXT PRIMARY KEY,
      productName TEXT NOT NULL,
      productPrice REAL DEFAULT 0,
      purchasePrice REAL DEFAULT 0,
      quantity INTEGER DEFAULT 0,
      hasInfiniteQuantity INTEGER DEFAULT 1,
      companyName TEXT DEFAULT '',
      containerSize TEXT DEFAULT '',
      batchNumber TEXT DEFAULT '',
      codeNumber TEXT DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_products_name ON products(productName);

    CREATE TABLE IF NOT EXISTS clients (
      _id TEXT PRIMARY KEY,
      clientName TEXT NOT NULL,
      clientNumber TEXT DEFAULT '',
      clientAddress TEXT DEFAULT '',
      isFiler INTEGER DEFAULT 0,
      ntnNumber TEXT DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(clientName);

    CREATE TABLE IF NOT EXISTS field_officers (
      _id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phoneNumber TEXT DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_fo_name ON field_officers(name);

    CREATE TABLE IF NOT EXISTS salesmen (
      _id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phoneNumber TEXT DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_sm_name ON salesmen(name);

    CREATE TABLE IF NOT EXISTS bills (
      _id TEXT PRIMARY KEY,
      billId INTEGER,
      clientId TEXT DEFAULT '',
      clientName TEXT DEFAULT '',
      clientAddress TEXT DEFAULT '',
      fieldOfficerId TEXT DEFAULT '',
      salesmanId TEXT DEFAULT '',
      billDate TEXT DEFAULT '',
      totalAmount REAL DEFAULT 0,
      items TEXT DEFAULT '[]',
      isCancelled INTEGER DEFAULT 0,
      stockTaken TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_bills_date ON bills(billDate);
    CREATE INDEX IF NOT EXISTS idx_bills_client ON bills(clientId);
    CREATE INDEX IF NOT EXISTS idx_bills_id ON bills(billId);

    CREATE TABLE IF NOT EXISTS client_products (
      _id TEXT PRIMARY KEY,
      clientId TEXT NOT NULL,
      productId TEXT NOT NULL,
      rate REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      extraDiscount REAL DEFAULT 0,
      lastUsed TEXT DEFAULT ''
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_cp_unique ON client_products(clientId, productId);

    CREATE TABLE IF NOT EXISTS settings (
      type TEXT PRIMARY KEY,
      data TEXT DEFAULT '{}'
    );
  `)

  addMissingColumn(db, "products", "batchNumber", "TEXT DEFAULT ''")
  addMissingColumn(db, "products", "codeNumber", "TEXT DEFAULT ''")
  addMissingColumn(db, "bills", "isCancelled", "INTEGER DEFAULT 0")
  addMissingColumn(db, "bills", "stockTaken", "TEXT")
  removeCopiedPurchasePrices(db)
}

/**
 * Versions up to 1.1.2 had no field for the purchase price and stored a copy of the selling price.
 * Done once, so that a purchase price entered later may be equal to the selling price.
 */
function removeCopiedPurchasePrices(db) {
  const isFirstRun = db.prepare("INSERT OR IGNORE INTO settings(type,data) VALUES('purchase-prices-checked','{}')").run().changes === 1
  if (isFirstRun) db.prepare("UPDATE products SET purchasePrice = 0 WHERE purchasePrice = productPrice").run()
}

function addMissingColumn(db, table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all()
  if (!columns.some(({ name }) => name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}

/** Open the data file, and make or complete its tables */
function openDatabase(file) {
  const db = new Database(file)
  db.pragma("journal_mode = WAL")
  db.pragma("synchronous = FULL")
  db.pragma("busy_timeout = 5000")
  createSchema(db)
  return db
}

/**
 * Short forms for the queries of the stores. Table and column names go into the SQL text, so they
 * must come from the code, never from a user. Values are always passed as parameters.
 */
function createQueries(db) {
  const run = (sql, params = []) => db.prepare(sql).run(...params)
  const queryAll = (sql, params = []) => db.prepare(sql).all(...params)
  const queryOne = (sql, params = []) => db.prepare(sql).get(...params) || null

  /** row holds a value for each column to store */
  function insertRow(table, row) {
    const columns = Object.keys(row)
    run(`INSERT INTO ${table}(${columns}) VALUES(${columns.map(() => "?")})`, Object.values(row))
  }

  /** Columns that are not in row keep their value */
  function updateRow(table, id, row) {
    run(`UPDATE ${table} SET ${Object.keys(row).map((column) => `${column} = ?`)} WHERE _id = ?`, [...Object.values(row), id])
  }

  return { run, queryAll, queryOne, insertRow, updateRow }
}

module.exports = { openDatabase, addMissingColumn, createSchema, createQueries }
