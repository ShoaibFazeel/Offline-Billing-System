// The parts of a page that lists one kind of record. editor comes from useRecordEditor.
import Icon from "./Icon"
import { LoadError, PageHeader, Spinner, TableHead, TableTitle } from "./PageParts"

export function RecordPageHeader({ icon, title, subtitle, addLabel, editor }) {
  return (
    <PageHeader icon={icon} title={title} subtitle={subtitle}>
      {editor.canEdit && (
        <button
          onClick={editor.openNew}
          className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold px-5 py-2.5 rounded-xl shadow-lg transition-all transform hover:-translate-y-0.5"
        >
          <Icon name="plus" className="w-5 h-5" strokeWidth="2.5" />
          {addLabel}
        </button>
      )}
    </PageHeader>
  )
}

export function SearchCard({ value, onChange, placeholder }) {
  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-4 mb-6">
      <div className="relative">
        <input
          type="text"
          autoFocus
          placeholder={placeholder}
          className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 text-sm font-medium transition-all"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <Icon name="search" className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
      </div>
    </div>
  )
}

const CELL_CLASSES = {
  main: "font-bold text-gray-900",
  normal: "text-gray-600 font-medium",
  light: "text-gray-500",
  price: "font-extrabold text-blue-700",
  badge: "",
}

/**
 * columns is a list of { title, look, render }: look is a key of CELL_CLASSES, and render(record)
 * returns what the cell shows. Users who may edit get a last column with Edit and Delete.
 * loading and error are only for a list that is loaded in pages.
 */
export function RecordTable({ title, count, columns, records, emptyText, editor, loading, loadingText, error, onRetry }) {
  const titles = columns.map((column) => column.title)
  if (editor.canEdit) titles.push("Actions")

  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 overflow-hidden">
      <TableTitle title={title} count={count} />
      <LoadError message={error} onRetry={onRetry} />
      {loading && records.length === 0 && <Spinner text={loadingText} />}

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <TableHead columns={titles} />
          <tbody className="bg-white divide-y divide-gray-200">
            {records.map((record) => (
              <tr key={record._id} className="hover:bg-slate-50/80 transition-colors">
                {columns.map(({ title: columnTitle, look = "normal", render }) => (
                  <td key={columnTitle} className={`px-6 py-4 whitespace-nowrap text-sm ${CELL_CLASSES[look]}`}>
                    {render(record)}
                  </td>
                ))}
                {editor.canEdit && (
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-medium">
                    <RowActions record={record} editor={editor} />
                  </td>
                )}
              </tr>
            ))}
            {records.length === 0 && (
              <tr>
                <td colSpan={titles.length} className="px-6 py-12 text-center text-sm text-gray-500">{emptyText}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const rowButtonClass = "inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors"

function RowActions({ record, editor }) {
  const { isBusy, confirmingId, setConfirmingId, openExisting, remove } = editor

  return (
    <div className="flex justify-end items-center gap-2">
      <button onClick={() => openExisting(record)} className={`${rowButtonClass} bg-blue-50 text-blue-700 hover:bg-blue-100`}>
        <Icon name="edit" className="w-3.5 h-3.5" />
        Edit
      </button>
      {confirmingId === record._id ? (
        <div className="flex items-center gap-1">
          <button
            onClick={() => remove(record._id)}
            disabled={isBusy}
            className="bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 rounded-xl text-xs font-bold shadow-sm"
          >
            {isBusy ? "Deleting..." : "Confirm"}
          </button>
          <button
            onClick={() => setConfirmingId(null)}
            disabled={isBusy}
            className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-2 py-1 rounded-xl text-xs font-bold"
          >
            Cancel
          </button>
        </div>
      ) : (
        <button
          onClick={() => setConfirmingId(record._id)}
          disabled={isBusy}
          className={`${rowButtonClass} bg-red-50 text-red-600 hover:bg-red-100`}
        >
          <Icon name="trash" className="w-3.5 h-3.5" />
          Delete
        </button>
      )}
    </div>
  )
}

/** The window for adding or editing a record. children are its form fields. */
export function RecordForm({ icon = "person", title, submitLabel, widthClass = "max-w-lg", editor, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className={`bg-white rounded-2xl shadow-2xl w-full ${widthClass} overflow-hidden border border-slate-100 transform transition-all`}>
        <div className="p-5 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white flex justify-between items-center">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Icon name={icon} className="w-5 h-5 text-blue-300" />
            {title}
          </h2>
          <button type="button" onClick={editor.close} className="text-gray-400 hover:text-white p-1 rounded-lg transition-colors">
            ✕
          </button>
        </div>

        <form onSubmit={editor.save} ref={editor.formRef} className="p-6 space-y-4">
          {children}
          <div className="pt-4 border-t border-gray-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={editor.close}
              className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-4 py-2 rounded-xl text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editor.isBusy}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2 rounded-xl text-xs shadow-md"
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
