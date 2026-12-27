function createActivitySchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS activity_log (
      _id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL,
      username TEXT NOT NULL,
      description TEXT NOT NULL,
      billKey TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_activity_bill ON activity_log(billKey);
  `)
}

/** Who did what, and when. getUsername gives the name of the logged-in user. */
function createActivityLog(db, getUsername) {
  createActivitySchema(db)

  function record(description, billKey = null) {
    db.prepare("INSERT INTO activity_log(at,username,description,billKey) VALUES(?,?,?,?)")
      .run(new Date().toISOString(), getUsername(), description, billKey)
  }

  /** Newest first */
  function list({ limit = 50, offset = 0 } = {}) {
    const total = db.prepare("SELECT COUNT(*) AS count FROM activity_log").get().count
    const data = db.prepare("SELECT _id,at,username,description FROM activity_log ORDER BY _id DESC LIMIT ? OFFSET ?").all(limit, offset)
    return { data, total, hasMore: offset + data.length < total }
  }

  /** Oldest first */
  const listForBill = (billKey) =>
    db.prepare("SELECT _id,at,username,description FROM activity_log WHERE billKey = ? ORDER BY _id").all(billKey)

  /** Once the bills are replaced, another bill can have the same key. The entries themselves stay. */
  const detachBills = () => db.prepare("UPDATE activity_log SET billKey = NULL").run()

  return { record, list, listForBill, detachBills }
}

module.exports = { createActivityLog }
