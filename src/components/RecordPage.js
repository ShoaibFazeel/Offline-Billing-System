// The parts of a page that lists one kind of record. editor comes from useRecordEditor.
import Icon from "./Icon"
import { DialogHeader, EmptyState, LoadError, PageHeader, PageWindow, Spinner, TableHead, TableTitle } from "./PageParts"

export function RecordPageHeader({ title, subtitle, addLabel, editor }) {
  return (
    <PageHeader title={title} subtitle={subtitle}>
      {editor.canEdit && (
        <button onClick={editor.openNew} className="pill-dark">
          <Icon name="plus" className="w-4 h-4" />
          {addLabel}
        </button>
      )}
    </PageHeader>
  )
}

export function SearchCard({ value, onChange, placeholder }) {
  return (
    <div className="relative mb-4">
      <input
        type="text"
        autoFocus
        placeholder={placeholder}
        className="field rounded-full py-3 pl-11"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
    </div>
  )
}

const CELL_CLASSES = {
  main: "font-semibold",
  normal: "",
  light: "text-ink-soft",
  price: "font-semibold tabular-nums",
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
    <section className="glass-card">
      <TableTitle title={title} count={count} />
      <LoadError message={error} onRetry={onRetry} />
      {loading && records.length === 0 && <Spinner text={loadingText} />}
      {!loading && records.length === 0 && <EmptyState text={emptyText} />}

      {records.length > 0 && (
        <div className="table-scroll">
          <table className="data-table">
            <TableHead columns={titles} />
            <tbody>
              {records.map((record) => (
                <tr key={record._id}>
                  {columns.map(({ title: columnTitle, look = "normal", render }) => (
                    <td key={columnTitle} className={`whitespace-nowrap ${CELL_CLASSES[look]}`}>{render(record)}</td>
                  ))}
                  {editor.canEdit && (
                    <td>
                      <RowActions record={record} editor={editor} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function RowActions({ record, editor }) {
  const { isBusy, confirmingId, setConfirmingId, openExisting, remove } = editor

  return (
    <div className="flex items-center justify-end gap-2">
      <button onClick={() => openExisting(record)} className="chip">
        <Icon name="edit" className="w-3.5 h-3.5" />
        Edit
      </button>
      {confirmingId === record._id ? (
        <>
          <button onClick={() => remove(record._id)} disabled={isBusy} className="chip-danger">
            {isBusy ? "Deleting..." : "Confirm"}
          </button>
          <button onClick={() => setConfirmingId(null)} disabled={isBusy} className="chip">Cancel</button>
        </>
      ) : (
        <button onClick={() => setConfirmingId(record._id)} disabled={isBusy} className="chip-red">
          <Icon name="trash" className="w-3.5 h-3.5" />
          Delete
        </button>
      )}
    </div>
  )
}

/** The window for adding or editing a record. children are its form fields. */
export function RecordForm({ title, submitLabel, widthClass = "max-w-lg", editor, children }) {
  return (
    <PageWindow>
      <div className="overlay">
        <div className={`dialog my-auto ${widthClass}`}>
          <DialogHeader title={title} onClose={editor.close} />
          <form onSubmit={editor.save} ref={editor.formRef} className="space-y-4 px-6 pb-6">
            {children}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={editor.close} className="pill-light">Cancel</button>
              <button type="submit" disabled={editor.isBusy} className="pill-dark">{submitLabel}</button>
            </div>
          </form>
        </div>
      </div>
    </PageWindow>
  )
}
