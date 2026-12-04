import { useState } from 'react'
import { api } from '../api'
import { CATEGORIES, toCents, todayISO } from '../money'

const inputClass =
    'h-11 w-full rounded-xl border border-violet-200 bg-white px-3 text-violet-950 outline-none transition placeholder:text-violet-300 focus:border-violet-500 focus:ring-4 focus:ring-violet-200'

// Unique key for each row, so removing a row from the middle keeps the others' typing intact.
let rowCounter = 0
const newRow = () => ({ key: rowCounter++, category: 'food', note: '', amount: '', spentOn: todayISO() })

// Adds discretionary expenses. Closed, it is just an "Add expenses" button. Open, the user
// fills in as many rows as they like and nothing is saved until "Save changes" (one
// POST /api/expenses/batch), so the dashboard and Judy refresh once, not once per expense.
//
// Props:
//   onSaved(expenses)  called after a successful save
//   alwaysOpen         skip the button and Cancel (first-time setup shows the rows right away)
//   saveLabel          text of the save button
//   actions            extra buttons shown before the save button (Back, Skip, ...)
export default function ExpenseForm({ onSaved, alwaysOpen = false, saveLabel = 'Save changes', actions = null }) {
    const [open, setOpen] = useState(alwaysOpen)
    const [rows, setRows] = useState(() => [newRow()])
    const [error, setError] = useState('')
    const [saving, setSaving] = useState(false)

    function updateRow(key, field, value) {
        setRows((current) => current.map((r) => (r.key === key ? { ...r, [field]: value } : r)))
    }

    function close() {
        setRows([newRow()])
        setError('')
        setOpen(alwaysOpen)
    }

    async function save(event) {
        event.preventDefault()
        setError('')

        // Rows with no amount and no note are blank and skipped, like the unused rows in the budget form.
        const filled = rows
            .map((row, index) => ({ row, number: index + 1 }))
            .filter(({ row }) => row.amount.trim() !== '' || row.note.trim() !== '')
        if (filled.length === 0) return setError('Enter an amount for at least one expense.')

        const expenses = []
        for (const { row, number } of filled) {
            const cents = toCents(row.amount)
            if (!cents) return setError(`Row ${number} needs an amount greater than $0.`)
            expenses.push({ amount_cents: cents, category: row.category, note: row.note.trim(), spent_on: row.spentOn })
        }

        setSaving(true)
        try {
            const data = await api('/expenses/batch', { method: 'POST', body: { expenses } })
            close()
            onSaved(data.expenses)
        } catch (err) {
            setError(err.message)
        } finally {
            setSaving(false)
        }
    }

    if (!open) {
        return (
            <section className="flex items-center justify-between gap-4 rounded-2xl bg-white p-6 shadow-sm shadow-violet-100">
                <h2 className="text-lg font-extrabold text-violet-950">Expenses</h2>
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    className="h-11 rounded-xl bg-violet-700 px-6 font-bold text-white transition hover:bg-violet-800"
                >
                    + Add expenses
                </button>
            </section>
        )
    }

    return (
        <form onSubmit={save} className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm shadow-violet-100">
            <div className="flex flex-col gap-1">
                <h2 className="text-lg font-extrabold text-violet-950">Add expenses</h2>
                <p className="text-sm text-violet-700">Add as many as you like. Judy reacts once you save.</p>
            </div>

            <div className="flex flex-col gap-4 lg:gap-3">
                {rows.map((row, index) => (
                    <div
                        key={row.key}
                        className="grid gap-2 rounded-xl border border-violet-100 p-3 sm:grid-cols-2 lg:grid-cols-[9rem_1fr_7rem_10rem_2.75rem] lg:border-0 lg:p-0"
                    >
                        <select
                            className={inputClass}
                            aria-label={`Expense ${index + 1} category`}
                            value={row.category}
                            onChange={(e) => updateRow(row.key, 'category', e.target.value)}
                        >
                            {CATEGORIES.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.emoji} {c.label}
                                </option>
                            ))}
                        </select>
                        <input
                            className={inputClass}
                            aria-label={`Expense ${index + 1} note`}
                            placeholder="Boba, again"
                            maxLength={120}
                            value={row.note}
                            onChange={(e) => updateRow(row.key, 'note', e.target.value)}
                        />
                        <div className="relative">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-violet-400">$</span>
                            <input
                                className={`${inputClass} pl-7`}
                                aria-label={`Expense ${index + 1} amount`}
                                inputMode="decimal"
                                placeholder="8.50"
                                value={row.amount}
                                onChange={(e) => updateRow(row.key, 'amount', e.target.value)}
                            />
                        </div>
                        <input
                            className={inputClass}
                            type="date"
                            aria-label={`Expense ${index + 1} date`}
                            max={todayISO()}
                            value={row.spentOn}
                            onChange={(e) => updateRow(row.key, 'spentOn', e.target.value)}
                        />
                        <button
                            type="button"
                            aria-label={`Remove expense ${index + 1}`}
                            disabled={rows.length === 1}
                            onClick={() => setRows((current) => current.filter((r) => r.key !== row.key))}
                            className="h-11 w-11 rounded-xl text-violet-400 transition hover:bg-violet-50 hover:text-violet-700 disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                            ✕
                        </button>
                    </div>
                ))}
            </div>

            <button
                type="button"
                onClick={() => setRows((current) => [...current, newRow()])}
                className="self-start rounded-xl px-3 py-2 text-sm font-bold text-violet-700 transition hover:bg-violet-50"
            >
                + Add another expense
            </button>

            {error && (
                <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                    {error}
                </p>
            )}

            <div className="flex flex-wrap gap-3">
                {actions}
                <button
                    type="submit"
                    disabled={saving}
                    className="h-12 rounded-xl bg-violet-700 px-6 font-bold text-white transition hover:bg-violet-800 disabled:opacity-60"
                >
                    {saving ? 'Saving…' : saveLabel}
                </button>
                {!alwaysOpen && (
                    <button
                        type="button"
                        onClick={close}
                        disabled={saving}
                        className="h-12 rounded-xl border border-violet-200 px-6 font-bold text-violet-800 transition hover:bg-violet-100"
                    >
                        Cancel
                    </button>
                )}
            </div>
        </form>
    )
}