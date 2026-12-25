import { useCallback, useEffect, useState } from "react"
import toast from "react-hot-toast"
import { NO_ACCESS, PERMISSIONS, changePermission } from "../../services/permissions.cjs"
import { useRunOnce } from "../hooks/useRunOnce"
import { useSession } from "../hooks/useSession"
import { getApiErrorMessage } from "../services/apiError"
import { TextField } from "./FormFields"
import { SectionTitle } from "./PageParts"

const LEVEL_LABELS = { none: "No access", read: "Read-only", write: "Read and write" }
const GROUPS = [...new Set(PERMISSIONS.map(({ group }) => group))]

// Without a read level, write is simply allowed or not
const getLevelLabel = (permission, level) =>
  level === "write" && !permission.levels.includes("read") ? "Allowed" : LEVEL_LABELS[level]

function RoleForm({ role, onSave, onCancel, isBusy }) {
  const [name, setName] = useState(role?.name || "")
  const [permissions, setPermissions] = useState(role?.permissions || NO_ACCESS)

  const handleSubmit = (event) => {
    event.preventDefault()
    if (Object.values(permissions).every((level) => level === "none")) {
      toast.error("Please allow at least one thing for this role")
      return
    }
    onSave({ _id: role?._id, name, permissions })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <h3 className="text-lg font-semibold tracking-tight">{role ? `Edit role: ${role.name}` : "Add new role"}</h3>
      <div className="max-w-md">
        <TextField id="roleName" label="Role Name" value={name} onChange={setName} placeholder="For example: Cashier" autoFocus required />
      </div>
      <div>
        <h4 className="font-semibold">Permissions</h4>
        <p className="mb-3 mt-0.5 text-sm text-ink-soft">Choose what people with this role can see and change.</p>
        <div className="space-y-4">
          {GROUPS.map((group) => (
            <div key={group} className="tile px-5 py-2">
              <h5 className="pb-1 pt-2 text-sm text-ink-soft">{group}</h5>
              {PERMISSIONS.filter((permission) => permission.group === group).map((permission) => (
                <div key={permission.key} className="flex items-center justify-between gap-4 border-t border-ink/10 py-3">
                  <div>
                    <label htmlFor={`permission-${permission.key}`} className="text-sm font-semibold">{permission.label}</label>
                    <p className="text-xs text-ink-soft">{permission.description}</p>
                  </div>
                  <select
                    id={`permission-${permission.key}`}
                    value={permissions[permission.key]}
                    onChange={(event) => setPermissions(changePermission(permissions, permission.key, event.target.value))}
                    className={`field w-44 shrink-0 py-2 ${permissions[permission.key] === "none" ? "font-normal text-ink-soft" : "font-semibold"}`}
                  >
                    {permission.levels.map((level) => (
                      <option key={level} value={level}>{getLevelLabel(permission, level)}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex gap-3">
        <button type="submit" disabled={isBusy} className="pill-dark">{role ? "Save Role" : "Create Role"}</button>
        <button type="button" onClick={onCancel} className="pill-light">Cancel</button>
      </div>
    </form>
  )
}

function AddUserForm({ roleId, onAdd, isBusy }) {
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (await onAdd({ username, password, roleId })) {
      setUsername("")
      setPassword("")
    }
  }

  return (
    <form onSubmit={handleSubmit} className="tile p-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TextField id="newUserName" label="Username" value={username} onChange={setUsername} required />
        <TextField id="newUserPassword" label="First Password" value={password} onChange={setPassword} hint="At least 6 characters. They choose their own at first login." required />
      </div>
      <button type="submit" disabled={isBusy} className="pill-dark mt-4">Add User</button>
    </form>
  )
}

function UserRow({ user, roles, isSelf, actions, isBusy }) {
  const [openPanel, setOpenPanel] = useState(null) // "password", "delete" or null
  const [password, setPassword] = useState("")

  const resetPassword = async (event) => {
    event.preventDefault()
    if (await actions.resetPassword({ _id: user._id, password })) {
      setPassword("")
      setOpenPanel(null)
    }
  }

  return (
    <li className="border-b border-ink/10 px-5 py-3.5 last:border-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className={`text-sm font-semibold ${user.isActive ? "" : "text-ink-soft line-through"}`}>{user.username}</span>
          {isSelf && <span className="badge">You</span>}
          {!user.isActive && <span className="badge-red">Turned off</span>}
          {user.isActive && user.mustChangePassword && (
            <span className="badge-amber">Must set new password</span>
          )}
        </div>
        {!isSelf && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Role of ${user.username}`}
              value={user.roleId}
              disabled={isBusy}
              onChange={(event) => actions.update({ _id: user._id, roleId: event.target.value }, `${user.username} was moved`)}
              className="field w-auto py-1.5 text-xs font-semibold"
            >
              {roles.map((role) => <option key={role._id} value={role._id}>{role.name}</option>)}
            </select>
            <button type="button" className="chip" onClick={() => setOpenPanel(openPanel === "password" ? null : "password")}>Reset Password</button>
            <button
              type="button"
              disabled={isBusy}
              className="chip"
              onClick={() => actions.update({ _id: user._id, isActive: !user.isActive }, `${user.username} was turned ${user.isActive ? "off" : "on"}`)}
            >
              {user.isActive ? "Turn Off" : "Turn On"}
            </button>
            {openPanel === "delete" ? (
              <>
                <button type="button" disabled={isBusy} className="chip-danger" onClick={() => actions.remove(user)}>Yes, delete user</button>
                <button type="button" className="chip" onClick={() => setOpenPanel(null)}>Keep</button>
              </>
            ) : (
              <button type="button" className="chip-red" onClick={() => setOpenPanel("delete")}>Delete</button>
            )}
          </div>
        )}
      </div>
      {openPanel === "password" && (
        <form onSubmit={resetPassword} className="mt-3 flex items-end gap-3 max-w-md">
          <div className="flex-1">
            <TextField id={`reset-${user._id}`} label="Temporary Password" value={password} onChange={setPassword} autoFocus required />
          </div>
          <button type="submit" disabled={isBusy} className="pill-dark">Reset</button>
        </form>
      )}
    </li>
  )
}

function RoleDetails({ role, roles, ownUserId, userActions, onEdit, onDelete, isBusy }) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const allowed = PERMISSIONS.filter(({ key }) => role.permissions[key] !== "none")

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold tracking-tight">{role.name}</h3>
        {!role.isBuiltIn && (
          <div className="flex gap-2">
            <button type="button" onClick={onEdit} className="chip">Edit Role</button>
            {confirmingDelete ? (
              <>
                <button type="button" disabled={isBusy} onClick={onDelete} className="chip-danger">Yes, delete role</button>
                <button type="button" onClick={() => setConfirmingDelete(false)} className="chip">Keep</button>
              </>
            ) : (
              <button
                type="button"
                disabled={role.users.length > 0}
                title={role.users.length > 0 ? "Move or delete its users first" : undefined}
                onClick={() => setConfirmingDelete(true)}
                className="chip-red"
              >
                Delete Role
              </button>
            )}
          </div>
        )}
      </div>

      {role.isBuiltIn ? (
        <p className="text-sm text-ink-soft">Full access to everything, including roles and users. This role cannot be changed.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {allowed.map((permission) => (
            <span key={permission.key} className="badge font-normal">
              {permission.label}: <strong>{getLevelLabel(permission, role.permissions[permission.key])}</strong>
            </span>
          ))}
        </div>
      )}

      <div>
        <h4 className="mb-3 font-semibold">Users ({role.users.length})</h4>
        {role.users.length > 0 && (
          <ul className="tile mb-4 p-0">
            {role.users.map((user) => (
              <UserRow key={user._id} user={user} roles={roles} isSelf={user._id === ownUserId} actions={userActions} isBusy={isBusy} />
            ))}
          </ul>
        )}
        <AddUserForm roleId={role._id} onAdd={userActions.add} isBusy={isBusy} />
      </div>
    </div>
  )
}

/** Settings tab where admins create roles, choose their permissions and add users to them */
export default function RoleManager() {
  const { session } = useSession()
  const [roles, setRoles] = useState([])
  const [selectedId, setSelectedId] = useState("admin")
  const [formMode, setFormMode] = useState(null) // "add", "edit" or null
  const [isBusy, runOnce] = useRunOnce()

  const loadRoles = useCallback(async () => {
    try {
      setRoles(await window.api.getRoles())
    } catch (error) {
      toast.error(getApiErrorMessage(error))
    }
  }, [])

  useEffect(() => {
    loadRoles()
  }, [loadRoles])

  /** Run a change, reload the list and report the result. Resolves to true when it worked. */
  const change = async (action, successMessage) => {
    let succeeded = false
    await runOnce(async () => {
      try {
        await action()
        await loadRoles()
        toast.success(successMessage)
        succeeded = true
      } catch (error) {
        toast.error(getApiErrorMessage(error))
      }
    })
    return succeeded
  }

  const saveRole = (role) =>
    change(async () => {
      setSelectedId(await window.api.saveRole(role))
      setFormMode(null)
    }, role._id ? "Role saved" : "Role created. Now add its users.")

  const deleteRole = (role) =>
    change(async () => {
      await window.api.deleteRole(role._id)
      setSelectedId("admin")
    }, "Role deleted")

  const userActions = {
    add: (user) => change(() => window.api.addUser(user), `${user.username.trim()} was added`),
    update: (changes, message) => change(() => window.api.updateUser(changes), message),
    resetPassword: (reset) => change(() => window.api.resetUserPassword(reset), "Password reset"),
    remove: (user) => change(() => window.api.deleteUser(user._id), `${user.username} was deleted`),
  }

  const selectedRole = roles.find((role) => role._id === selectedId)

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <SectionTitle className="" title="Manage Roles" subtitle="Create roles, choose what they can do, and add users to them" />
        <button type="button" onClick={() => setFormMode("add")} className="pill-dark">Add New Role</button>
      </div>
      <div className="flex flex-col lg:flex-row gap-6">
        <ul className="shrink-0 space-y-1 lg:w-56">
          {roles.map((role) => (
            <li key={role._id}>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(role._id)
                  setFormMode(null)
                }}
                className={`w-full flex justify-between items-center gap-2 rounded-full px-4 py-2.5 text-left text-sm font-semibold transition-colors ${role._id === selectedId && formMode !== "add" ? "bg-main text-on-main" : "hover:bg-surface/70"}`}
              >
                <span className="truncate">{role.name}</span>
                <span className="text-xs tabular-nums opacity-80">{role.users.length}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex-1 min-w-0">
          {formMode ? (
            <RoleForm
              key={formMode === "add" ? "add" : selectedId}
              role={formMode === "edit" ? selectedRole : null}
              onSave={saveRole}
              onCancel={() => setFormMode(null)}
              isBusy={isBusy}
            />
          ) : (
            selectedRole && (
              <RoleDetails
                key={selectedRole._id}
                role={selectedRole}
                roles={roles}
                ownUserId={session.userId}
                userActions={userActions}
                onEdit={() => setFormMode("edit")}
                onDelete={() => deleteRole(selectedRole)}
                isBusy={isBusy}
              />
            )
          )}
        </div>
      </div>
    </div>
  )
}
