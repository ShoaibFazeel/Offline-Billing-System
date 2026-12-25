import { useCallback, useEffect, useState } from "react"
import toast from "react-hot-toast"
import { NO_ACCESS, PERMISSIONS, changePermission } from "../../services/permissions.cjs"
import { useRunOnce } from "../hooks/useRunOnce"
import { useSession } from "../hooks/useSession"
import { getApiErrorMessage } from "../services/apiError"
import { primaryButtonClass, TextField } from "./FormFields"

const LEVEL_LABELS = { none: "No access", read: "Read-only", write: "Read and write" }
const GROUPS = [...new Set(PERMISSIONS.map(({ group }) => group))]

const smallButtonClass = "px-3 py-1.5 rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
const grayButtonClass = `${smallButtonClass} bg-gray-100 hover:bg-gray-200 text-gray-700`
const redButtonClass = `${smallButtonClass} bg-red-50 hover:bg-red-100 text-red-600`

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
      <h3 className="text-base font-extrabold text-gray-900">{role ? `Edit role: ${role.name}` : "Add new role"}</h3>
      <div className="max-w-md">
        <TextField id="roleName" label="Role Name" value={name} onChange={setName} placeholder="For example: Cashier" autoFocus required />
      </div>
      <div>
        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700">Permissions</h4>
        <p className="text-xs text-gray-500 mt-1 mb-3">Choose what people with this role can see and change.</p>
        <div className="border border-gray-200 rounded-2xl overflow-hidden">
          {GROUPS.map((group) => (
            <div key={group}>
              <div className="px-4 py-2 bg-slate-50 border-b border-gray-200 text-xs font-extrabold text-gray-500 uppercase tracking-wider">{group}</div>
              {PERMISSIONS.filter((permission) => permission.group === group).map((permission) => (
                <div key={permission.key} className="flex items-center justify-between gap-4 px-4 py-3 border-b border-gray-100">
                  <div>
                    <label htmlFor={`permission-${permission.key}`} className="text-sm font-bold text-gray-900">{permission.label}</label>
                    <p className="text-xs text-gray-500">{permission.description}</p>
                  </div>
                  <select
                    id={`permission-${permission.key}`}
                    value={permissions[permission.key]}
                    onChange={(event) => setPermissions(changePermission(permissions, permission.key, event.target.value))}
                    className={`w-40 shrink-0 p-2 border rounded-xl text-xs font-bold ${permissions[permission.key] === "none" ? "bg-white border-gray-300 text-gray-500" : "bg-blue-50 border-blue-300 text-blue-800"}`}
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
        <button type="submit" disabled={isBusy} className={primaryButtonClass}>{role ? "Save Role" : "Create Role"}</button>
        <button type="button" onClick={onCancel} className={grayButtonClass}>Cancel</button>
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
    <form onSubmit={handleSubmit} className="p-4 bg-slate-50 border border-gray-200 rounded-2xl">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TextField id="newUserName" label="Username" value={username} onChange={setUsername} required />
        <TextField id="newUserPassword" label="First Password" value={password} onChange={setPassword} hint="At least 6 characters. They choose their own at first login." required />
      </div>
      <button type="submit" disabled={isBusy} className={`${primaryButtonClass} mt-4`}>Add User</button>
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
    <li className="p-4 border-b border-gray-100 last:border-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className={`text-sm font-bold ${user.isActive ? "text-gray-900" : "text-gray-400 line-through"}`}>{user.username}</span>
          {isSelf && <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-extrabold uppercase rounded-md">You</span>}
          {!user.isActive && <span className="px-2 py-0.5 bg-red-100 text-red-700 text-[10px] font-extrabold uppercase rounded-md">Turned off</span>}
          {user.isActive && user.mustChangePassword && (
            <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase rounded-md">Must set new password</span>
          )}
        </div>
        {!isSelf && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Role of ${user.username}`}
              value={user.roleId}
              disabled={isBusy}
              onChange={(event) => actions.update({ _id: user._id, roleId: event.target.value }, `${user.username} was moved`)}
              className="p-1.5 bg-white border border-gray-300 rounded-xl text-xs font-bold text-gray-700"
            >
              {roles.map((role) => <option key={role._id} value={role._id}>{role.name}</option>)}
            </select>
            <button type="button" className={grayButtonClass} onClick={() => setOpenPanel(openPanel === "password" ? null : "password")}>Reset Password</button>
            <button
              type="button"
              disabled={isBusy}
              className={grayButtonClass}
              onClick={() => actions.update({ _id: user._id, isActive: !user.isActive }, `${user.username} was turned ${user.isActive ? "off" : "on"}`)}
            >
              {user.isActive ? "Turn Off" : "Turn On"}
            </button>
            {openPanel === "delete" ? (
              <>
                <button type="button" disabled={isBusy} className={`${smallButtonClass} bg-red-600 hover:bg-red-700 text-white`} onClick={() => actions.remove(user)}>Yes, delete user</button>
                <button type="button" className={grayButtonClass} onClick={() => setOpenPanel(null)}>Keep</button>
              </>
            ) : (
              <button type="button" className={redButtonClass} onClick={() => setOpenPanel("delete")}>Delete</button>
            )}
          </div>
        )}
      </div>
      {openPanel === "password" && (
        <form onSubmit={resetPassword} className="mt-3 flex items-end gap-3 max-w-md">
          <div className="flex-1">
            <TextField id={`reset-${user._id}`} label="Temporary Password" value={password} onChange={setPassword} autoFocus required />
          </div>
          <button type="submit" disabled={isBusy} className={primaryButtonClass}>Reset</button>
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
        <h3 className="text-base font-extrabold text-gray-900">{role.name}</h3>
        {!role.isBuiltIn && (
          <div className="flex gap-2">
            <button type="button" onClick={onEdit} className={grayButtonClass}>Edit Role</button>
            {confirmingDelete ? (
              <>
                <button type="button" disabled={isBusy} onClick={onDelete} className={`${smallButtonClass} bg-red-600 hover:bg-red-700 text-white`}>Yes, delete role</button>
                <button type="button" onClick={() => setConfirmingDelete(false)} className={grayButtonClass}>Keep</button>
              </>
            ) : (
              <button
                type="button"
                disabled={role.users.length > 0}
                title={role.users.length > 0 ? "Move or delete its users first" : undefined}
                onClick={() => setConfirmingDelete(true)}
                className={redButtonClass}
              >
                Delete Role
              </button>
            )}
          </div>
        )}
      </div>

      {role.isBuiltIn ? (
        <p className="text-sm text-gray-600">Full access to everything, including roles and users. This role cannot be changed.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {allowed.map((permission) => (
            <span key={permission.key} className="px-2.5 py-1 bg-blue-50 border border-blue-200 text-blue-800 rounded-lg text-xs font-semibold">
              {permission.label}: <strong>{getLevelLabel(permission, role.permissions[permission.key])}</strong>
            </span>
          ))}
        </div>
      )}

      <div>
        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700 mb-3">Users ({role.users.length})</h4>
        {role.users.length > 0 && (
          <ul className="border border-gray-200 rounded-2xl mb-4">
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
      <div className="mb-6 pb-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-gray-900">Manage Roles</h2>
          <p className="text-xs text-gray-500 mt-1">Create roles, choose what they can do, and add users to them</p>
        </div>
        <button type="button" onClick={() => setFormMode("add")} className={primaryButtonClass}>Add New Role</button>
      </div>
      <div className="flex flex-col lg:flex-row gap-6">
        <ul className="lg:w-56 shrink-0 space-y-1.5">
          {roles.map((role) => (
            <li key={role._id}>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(role._id)
                  setFormMode(null)
                }}
                className={`w-full flex justify-between items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-left transition-colors ${role._id === selectedId && formMode !== "add" ? "bg-blue-600 text-white" : "bg-slate-50 hover:bg-slate-100 text-gray-700"}`}
              >
                <span className="truncate">{role.name}</span>
                <span className="text-xs opacity-75">{role.users.length}</span>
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
