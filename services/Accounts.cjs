const { randomBytes, randomUUID, scryptSync, timingSafeEqual } = require("crypto")
const { addMissingColumn } = require("./Database.cjs")
const { FULL_ACCESS, hasLevel, normalizePermissions } = require("./permissions.cjs")

const TECH_ADMIN = "tech-admin"
const ADMIN = "admin"
const BUILT_IN_ROLES = [
  { _id: TECH_ADMIN, name: "Tech Admin" },
  { _id: ADMIN, name: "Admin" },
]
// Only for the first login: the app then asks for a new password
const DEFAULT_TECH_ADMIN = { username: "Shoaib", password: "techadmin" }
const DEFAULT_ADMIN = { username: "admin", password: "admin" }
const THEMES = ["light", "dark"]
const MIN_PASSWORD_LENGTH = 6
// After this many wrong passwords in a row, each further one makes the wait twice as long
const FREE_ATTEMPTS = 5
const FIRST_WAIT_SECONDS = 30
const MAX_WAIT_SECONDS = 15 * 60

function hashPassword(password) {
  const salt = randomBytes(16)
  return `${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`
}

function isPassword(password, passwordHash) {
  const [salt, hash] = passwordHash.split(":").map((part) => Buffer.from(part, "hex"))
  return timingSafeEqual(scryptSync(String(password ?? ""), salt, 64), hash)
}

// Checked for unknown usernames, so that they take as long as a wrong password
const UNUSED_PASSWORD_HASH = hashPassword(randomUUID())

/** Returns whether the tables are new, which is the only time the default logins are created */
function createAccountsSchema(db) {
  const isNew = !db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get()
  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      _id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      permissions TEXT DEFAULT '{}'
    );
    CREATE TABLE IF NOT EXISTS users (
      _id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      passwordHash TEXT NOT NULL,
      roleId TEXT NOT NULL REFERENCES roles(_id),
      isActive INTEGER DEFAULT 1,
      mustChangePassword INTEGER DEFAULT 1
    );
  `)
  addMissingColumn(db, "users", "theme", "TEXT DEFAULT 'light'")
  return isNew
}

/** Users, roles and the current login. Every action checks the database, so changes apply at once. */
function createAccounts(db, { now = Date.now } = {}) {
  let currentUserId = null
  let isLocked = false

  const queryOne = (sql, ...params) => db.prepare(sql).get(...params) || null
  const run = (sql, ...params) => db.prepare(sql).run(...params)

  function insertUser({ username, password, roleId, mustChangePassword = true }) {
    const _id = randomUUID()
    run(
      "INSERT INTO users(_id,username,passwordHash,roleId,mustChangePassword) VALUES(?,?,?,?,?)",
      _id, username, hashPassword(password), roleId, mustChangePassword ? 1 : 0,
    )
    return _id
  }

  /** The admin login of versions up to 1.1.2, which was saved as plain text */
  function takeOldAdminLogin() {
    const row = queryOne("SELECT data FROM settings WHERE type = 'credentials'")
    if (!row) return DEFAULT_ADMIN
    db.pragma("secure_delete = ON")
    run("DELETE FROM settings WHERE type = 'credentials'")
    try {
      const saved = JSON.parse(row.data)
      return {
        username: String(saved?.username || "").trim() || DEFAULT_ADMIN.username,
        password: String(saved?.password || DEFAULT_ADMIN.password),
      }
    } catch {
      return DEFAULT_ADMIN
    }
  }

  db.transaction(() => {
    const isNew = createAccountsSchema(db)
    for (const { _id, name } of BUILT_IN_ROLES) run("INSERT OR IGNORE INTO roles(_id,name) VALUES(?,?)", _id, name)
    // Never again later: deleting the users from the file must not bring the default passwords back
    if (!isNew) return
    const login = takeOldAdminLogin()
    insertUser({ ...login, roleId: ADMIN, mustChangePassword: login.password === DEFAULT_ADMIN.password })
    const nameTaken = queryOne("SELECT 1 FROM users WHERE username = ?", DEFAULT_TECH_ADMIN.username)
    insertUser({ ...DEFAULT_TECH_ADMIN, username: nameTaken ? "techadmin" : DEFAULT_TECH_ADMIN.username, roleId: TECH_ADMIN })
  })()

  // ── Current login ──────────────────────────────────────────────

  const isAdminRole = (roleId) => roleId === TECH_ADMIN || roleId === ADMIN
  const rolePermissions = (role) => (isAdminRole(role._id) ? FULL_ACCESS : normalizePermissions(JSON.parse(role.permissions)))

  function getSession() {
    const user = currentUserId && queryOne("SELECT * FROM users WHERE _id = ? AND isActive = 1", currentUserId)
    if (!user) return null
    const role = queryOne("SELECT * FROM roles WHERE _id = ?", user.roleId)
    return {
      userId: user._id,
      username: user.username,
      roleName: role.name,
      isAdmin: isAdminRole(role._id),
      isTechAdmin: role._id === TECH_ADMIN,
      mustChangePassword: user.mustChangePassword === 1,
      isLocked,
      theme: user.theme,
      permissions: rolePermissions(role),
    }
  }

  /** Wrong passwords in a row, kept in the database so that restarting the app does not help */
  function getAttempts() {
    try {
      const { failures, waitUntil } = JSON.parse(queryOne("SELECT data FROM settings WHERE type = 'login-attempts'").data)
      return { failures: Number(failures) || 0, waitUntil: Number(waitUntil) || 0 }
    } catch {
      return { failures: 0, waitUntil: 0 }
    }
  }

  /** Every password check of the app goes through here, so that nobody can try them all */
  function checkPassword(password, passwordHash, message) {
    const { failures, waitUntil } = getAttempts()
    // The longest wait also holds when the computer's clock was turned back
    const secondsLeft = Math.min(Math.ceil((waitUntil - now()) / 1000), MAX_WAIT_SECONDS)
    if (secondsLeft > 0) {
      const wait = secondsLeft > 60 ? `${Math.ceil(secondsLeft / 60)} minutes` : `${secondsLeft} seconds`
      throw new Error(`Too many wrong passwords. Please try again in ${wait}.`)
    }
    if (isPassword(password, passwordHash)) {
      run("DELETE FROM settings WHERE type = 'login-attempts'")
      return
    }
    const extraFailures = failures + 1 - FREE_ATTEMPTS
    const waitSeconds = extraFailures < 0 ? 0 : Math.min(FIRST_WAIT_SECONDS * 2 ** extraFailures, MAX_WAIT_SECONDS)
    run(
      "INSERT OR REPLACE INTO settings(type,data) VALUES('login-attempts',?)",
      JSON.stringify({ failures: failures + 1, waitUntil: now() + waitSeconds * 1000 }),
    )
    throw new Error(message)
  }

  function login({ username, password } = {}) {
    logout()
    if (!queryOne("SELECT 1 FROM users")) throw new Error("The logins are missing from the database. Please contact support.")
    const user = queryOne("SELECT * FROM users WHERE username = ?", String(username ?? "").trim())
    checkPassword(password, user?.passwordHash || UNUSED_PASSWORD_HASH, "Wrong username or password")
    if (!user.isActive) throw new Error("This account is turned off. Please ask your admin.")
    currentUserId = user._id
    rememberTheme(user.theme)
    return getSession()
  }

  function logout() {
    currentUserId = null
    isLocked = false
  }

  /** Keeps the user logged in, but nothing works until they enter their password */
  function lock() {
    isLocked = currentUserId !== null
  }

  function unlock(password) {
    const user = queryOne("SELECT * FROM users WHERE _id = ? AND isActive = 1", currentUserId)
    if (!user) {
      logout()
      return null
    }
    checkPassword(password, user.passwordHash, "Wrong password")
    isLocked = false
    return getSession()
  }

  const can = (key, level) => hasLevel(getSession()?.permissions, key, level)

  /** Throws unless the current user may do something with this access rule (see accessRules.cjs) */
  function authorize(rule) {
    if (rule === "public") return
    const session = getSession()
    if (!session) throw new Error("Please log in first")
    if (session.isLocked) throw new Error("The app is locked. Please enter your password.")
    if (rule === "signedIn") return
    if (session.mustChangePassword) throw new Error("Please choose a new password first")
    if (rule === "user") return
    const adminRules = { admin: session.isAdmin, techAdmin: session.isTechAdmin }
    const allowed = Object.hasOwn(adminRules, rule) ? adminRules[rule] : rule.some(([key, level]) => hasLevel(session.permissions, key, level))
    if (!allowed) throw new Error("Your role does not allow this")
  }

  // ── Checks ─────────────────────────────────────────────────────

  function checkUsername(username, ownId = "") {
    const name = String(username ?? "").trim()
    if (!name) throw new Error("Please enter a username")
    if (queryOne("SELECT 1 FROM users WHERE username = ? AND _id != ?", name, ownId)) throw new Error("This username is already used")
    return name
  }

  function checkNewPassword(password) {
    if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`The password must have at least ${MIN_PASSWORD_LENGTH} characters`)
    }
    return password
  }

  /** The Tech Admin role is for one account only: nobody can be added to it */
  function checkAssignableRole(roleId) {
    if (roleId === TECH_ADMIN || !queryOne("SELECT 1 FROM roles WHERE _id = ?", roleId)) throw new Error("This role does not exist")
    return roleId
  }

  /** A user the current admin may change: not themself, and never the Tech Admin */
  function getManagedUser(userId) {
    const user = queryOne("SELECT * FROM users WHERE _id = ?", userId)
    if (!user || user.roleId === TECH_ADMIN) throw new Error("This user does not exist")
    if (user._id === currentUserId) throw new Error("Use My Profile to change your own account")
    return user
  }

  // ── Own account ────────────────────────────────────────────────

  function updateOwnAccount({ username, currentPassword, newPassword } = {}) {
    const user = queryOne("SELECT * FROM users WHERE _id = ?", currentUserId)
    checkPassword(currentPassword, user.passwordHash, "Your current password is wrong")
    const name = checkUsername(username ?? user.username, user._id)
    if (newPassword) {
      checkNewPassword(newPassword)
      if (newPassword === currentPassword) throw new Error("Please choose a password different from the current one")
    } else if (user.mustChangePassword) {
      throw new Error("Please choose a new password")
    }
    run(
      "UPDATE users SET username = ?, passwordHash = ?, mustChangePassword = 0 WHERE _id = ?",
      name, newPassword ? hashPassword(newPassword) : user.passwordHash, user._id,
    )
    return getSession()
  }

  /** The login page keeps the colors of whoever used the app last */
  const rememberTheme = (theme) => run("INSERT OR REPLACE INTO settings(type,data) VALUES('last-theme',?)", theme)

  function getLastTheme() {
    const theme = queryOne("SELECT data FROM settings WHERE type = 'last-theme'")?.data
    return THEMES.includes(theme) ? theme : "light"
  }

  function setOwnTheme(theme) {
    if (!THEMES.includes(theme)) throw new Error("Please choose the light or the dark theme")
    run("UPDATE users SET theme = ? WHERE _id = ?", theme, currentUserId)
    rememberTheme(theme)
    return getSession()
  }

  // ── Roles and users ────────────────────────────────────────────

  function getRoles() {
    const users = db.prepare("SELECT _id, username, roleId, isActive, mustChangePassword FROM users ORDER BY username").all()
    return db.prepare("SELECT * FROM roles ORDER BY name").all()
      .filter((role) => role._id !== TECH_ADMIN)
      .map((role) => ({
        _id: role._id,
        name: role.name,
        isBuiltIn: role._id === ADMIN,
        permissions: rolePermissions(role),
        users: users
          .filter((user) => user.roleId === role._id)
          .map((user) => ({ ...user, isActive: user.isActive === 1, mustChangePassword: user.mustChangePassword === 1 })),
      }))
      .sort((a, b) => Number(b.isBuiltIn) - Number(a.isBuiltIn))
  }

  function saveRole({ _id, name, permissions } = {}) {
    if (isAdminRole(_id)) throw new Error("This role cannot be changed")
    const roleName = String(name ?? "").trim()
    if (!roleName) throw new Error("Please enter a role name")
    if (queryOne("SELECT 1 FROM roles WHERE name = ? AND _id != ?", roleName, _id || "")) throw new Error("A role with this name already exists")

    const data = JSON.stringify(normalizePermissions(permissions))
    if (!_id) {
      const newId = randomUUID()
      run("INSERT INTO roles(_id,name,permissions) VALUES(?,?,?)", newId, roleName, data)
      return newId
    }
    if (run("UPDATE roles SET name = ?, permissions = ? WHERE _id = ?", roleName, data, _id).changes === 0) throw new Error("This role does not exist")
    return _id
  }

  function deleteRole(roleId) {
    if (isAdminRole(roleId)) throw new Error("This role cannot be deleted")
    if (queryOne("SELECT 1 FROM users WHERE roleId = ?", roleId)) throw new Error("Move or delete the users of this role first")
    run("DELETE FROM roles WHERE _id = ?", roleId)
  }

  function addUser({ username, password, roleId } = {}) {
    return insertUser({ username: checkUsername(username), password: checkNewPassword(password), roleId: checkAssignableRole(roleId) })
  }

  function updateUser({ _id, roleId, isActive } = {}) {
    const user = getManagedUser(_id)
    run(
      "UPDATE users SET roleId = ?, isActive = ? WHERE _id = ?",
      roleId === undefined ? user.roleId : checkAssignableRole(roleId),
      isActive === undefined ? user.isActive : isActive ? 1 : 0,
      user._id,
    )
  }

  function resetUserPassword({ _id, password } = {}) {
    const user = getManagedUser(_id)
    run("UPDATE users SET passwordHash = ?, mustChangePassword = 1 WHERE _id = ?", hashPassword(checkNewPassword(password)), user._id)
  }

  function deleteUser(userId) {
    run("DELETE FROM users WHERE _id = ?", getManagedUser(userId)._id)
  }

  const getUserLabel = (userId) => queryOne("SELECT username FROM users WHERE _id = ?", userId)?.username || "unknown user"
  const getRoleLabel = (roleId) => queryOne("SELECT name FROM roles WHERE _id = ?", roleId)?.name || "unknown role"

  return {
    getSession, login, logout, lock, unlock, can, authorize, updateOwnAccount, getLastTheme, setOwnTheme,
    getRoles, saveRole, deleteRole, addUser, updateUser, resetUserPassword, deleteUser,
    getUserLabel, getRoleLabel,
  }
}

module.exports = { createAccounts }
