import { useState } from 'react'
import { CATEGORIES, categoryFor, centsToInput, formatMoney, toCents, todayISO } from '../money'

const dateLabel = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

const inputClass =
  'h-10 w-full rounded-xl border border-violet-200 bg-white px-3 text-violet-950 outline-none transition placeholder:text-violet-300 focus:border-violet-500 focus:ring-4 focus:ring-violet-200'

// One expense opened for editing: note, category, amount and date, saved with PUT /api/expenses/:id.
function EditExpense({ expense, onSave, onCancel }) {
  const [note, setNote] = useState(expense.note)
  const [category, setCategory] = useState(expense.category)
  const [amount, setAmount] = useState(centsToInput(expense.amount_cents))
  const [spentOn, setSpentOn] = useState(expense.spent_on)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function save(event) {
    event.preventDefault()
    setError('')
    const cents = toCents(amount)
    if (!cents) return setError('Enter an amount greater than $0.')
    setSaving(true)
    try {
      await onSave(expense, { amount_cents: cents, category, note: note.trim(), spent_on: spentOn })
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3 rounded-xl bg-violet-50 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium text-violet-950">
          What was it?
          <input className={inputClass} maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-violet-950">
          Category
          <select className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.emoji} {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-violet-950">
          Amount
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-violet-400">$</span>
            <input
              className={`${inputClass} pl-7`}
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-violet-950">
          Date
          <input
            className={inputClass}
            type="date"
            max={todayISO()}
            value={spentOn}
            onChange={(e) => setSpentOn(e.target.value)}
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="h-10 rounded-xl bg-violet-700 px-5 text-sm font-bold text-white transition hover:bg-violet-800 disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-10 rounded-xl border border-violet-200 bg-white px-5 text-sm font-bold text-violet-800 transition hover:bg-violet-100"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}

// This month's expenses, newest first. Each row can be edited (PUT /api/expenses/:id)
// or deleted (DELETE /api/expenses/:id).
export default function ExpenseList({ expenses, onDelete, onUpdate }) {
  const [editingId, setEditingId] = useState(null)

  async function save(expense, changes) {
    await onUpdate(expense, changes) // throws on failure, so the form can show the error
    setEditingId(null)
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm shadow-violet-100">
      <h2 className="text-lg font-extrabold text-violet-950">
        This month&apos;s spending <span className="font-medium text-violet-500">({expenses.length})</span>
      </h2>

      {expenses.length === 0 ? (
        <p className="rounded-xl bg-violet-50 px-4 py-6 text-center text-violet-700">
          Nothing yet. Judy is suspicious.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-violet-100">
          {expenses.map((expense) => {
            const category = categoryFor(expense.category)
            const name = `${expense.note || category.label}, ${formatMoney(expense.amount_cents)}`
            if (editingId === expense.id) {
              return (
                <li key={expense.id} className="py-3">
                  <EditExpense expense={expense} onSave={save} onCancel={() => setEditingId(null)} />
                </li>
              )
            }
            return (
              <li key={expense.id} className="group flex items-center gap-3 py-3">
                <span
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg"
                  style={{ background: `${category.color}1a` }}
                  aria-hidden="true"
                >
                  {category.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-violet-950">{expense.note || category.label}</p>
                  <p className="text-sm text-violet-600">
                    {category.label} · {dateLabel(expense.spent_on)}
                  </p>
                </div>
                <span className="font-bold text-violet-950">{formatMoney(expense.amount_cents)}</span>
                <button
                  type="button"
                  onClick={() => setEditingId(expense.id)}
                  aria-label={`Edit ${name}`}
                  className="h-9 w-9 rounded-lg text-violet-300 transition hover:bg-violet-50 hover:text-violet-700 focus:text-violet-700"
                >
                  ✎
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(expense)}
                  aria-label={`Delete ${name}`}
                  className="h-9 w-9 rounded-lg text-violet-300 transition hover:bg-rose-50 hover:text-rose-600 focus:text-rose-600"
                >
                  ✕
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
