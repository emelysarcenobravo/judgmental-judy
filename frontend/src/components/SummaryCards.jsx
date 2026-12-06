import { useState } from 'react'
import { categoryFor, formatMoney } from '../money'

function Row({ label, value, strong = false, alert = false }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className={strong ? 'font-bold text-violet-950' : 'text-violet-800'}>{label}</span>
      <span className={`${strong ? 'font-extrabold' : 'font-medium'} ${alert ? 'text-rose-600' : 'text-violet-950'}`}>
        {value}
      </span>
    </div>
  )
}

const Divider = () => <hr className="border-violet-100" />

// The four numbers from GET /api/summary, plus how much fun money is left. Necessities,
// Discretionary spent and Left to spend open a breakdown showing where the number comes from.
export default function SummaryCards({ summary, budget, onEditBudget }) {
  const [open, setOpen] = useState(null) // 'necessities' | 'spent' | 'left' | null
  const overspent = summary.left_cents < 0
  const cards = [
    { id: null, label: 'Monthly income', value: summary.income_cents },
    { id: 'necessities', label: 'Necessities', value: summary.necessities_cents },
    { id: 'spent', label: 'Discretionary spent', value: summary.spent_cents },
    { id: 'left', label: overspent ? 'Over budget by' : 'Left to spend', value: Math.abs(summary.left_cents), alert: overspent },
  ]
  // Bar color shifts as the fun money runs out.
  const barColor =
    summary.percent_left > 50 ? 'bg-emerald-500' : summary.percent_left > 20 ? 'bg-amber-400' : 'bg-rose-500'

  const details = {
    necessities: (
      <>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-violet-950">Your necessities</h3>
          <button
            type="button"
            onClick={onEditBudget}
            className="rounded-lg px-2 py-1 text-sm font-bold text-violet-700 transition hover:bg-violet-50"
          >
            Edit monthly budget
          </button>
        </div>
        {budget.necessities.length === 0 ? (
          <p className="text-sm text-violet-500">None yet. Add bills like rent or your phone plan.</p>
        ) : (
          budget.necessities.map((n) => <Row key={n.id} label={n.name} value={formatMoney(n.amount_cents)} />)
        )}
        <Divider />
        <Row label="Total necessities" value={formatMoney(summary.necessities_cents)} strong />
      </>
    ),
    spent: (
      <>
        <h3 className="font-bold text-violet-950">Discretionary spending by category</h3>
        {summary.by_category.length === 0 ? (
          <p className="text-sm text-violet-500">Nothing spent this month yet.</p>
        ) : (
          summary.by_category.map((c) => {
            const category = categoryFor(c.category)
            return <Row key={c.category} label={`${category.emoji} ${category.label}`} value={formatMoney(c.total_cents)} />
          })
        )}
        <Divider />
        <Row label="Total discretionary spent" value={formatMoney(summary.spent_cents)} strong />
      </>
    ),
    left: (
      <>
        <h3 className="font-bold text-violet-950">How {overspent ? '"Over budget by"' : '"Left to spend"'} is calculated</h3>
        <Row label="Monthly income" value={formatMoney(summary.income_cents)} />
        <Row label="− Necessities" value={formatMoney(summary.necessities_cents)} />
        <Divider />
        <Row label="= Fun money for the month" value={formatMoney(summary.discretionary_cents)} strong />
        <Row label="− Discretionary spent" value={formatMoney(summary.spent_cents)} />
        <Divider />
        <Row
          label={overspent ? '= Over budget by' : '= Left to spend'}
          value={formatMoney(Math.abs(summary.left_cents))}
          strong
          alert={overspent}
        />
      </>
    ),
  }

  return (
    <section className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const body = (
            <>
              <span className="flex items-center justify-between gap-2 text-sm font-medium text-violet-600">
                {card.label}
                {card.id && (
                  <span aria-hidden="true" className="text-xs text-violet-400">
                    {open === card.id ? 'Hide ▲' : 'Details ▼'}
                  </span>
                )}
              </span>
              <span className={`text-3xl font-extrabold ${card.alert ? 'text-rose-600' : 'text-violet-950'}`}>
                {formatMoney(card.value)}
              </span>
            </>
          )
          const base = 'flex flex-col gap-2 rounded-2xl bg-white p-6 text-left shadow-sm shadow-violet-100'
          return card.id ? (
            <button
              key={card.label}
              type="button"
              onClick={() => setOpen(open === card.id ? null : card.id)}
              aria-expanded={open === card.id}
              aria-controls="summary-details"
              className={`${base} transition hover:ring-2 hover:ring-violet-200 ${
                open === card.id ? 'ring-2 ring-violet-500' : ''
              }`}
            >
              {body}
            </button>
          ) : (
            <div key={card.label} className={base}>
              {body}
            </div>
          )
        })}
      </div>

      {open && (
        <div id="summary-details" className="flex flex-col gap-3 rounded-2xl bg-white p-6 shadow-sm shadow-violet-100">
          {details[open]}
        </div>
      )}

      <div className="rounded-2xl bg-white p-6 shadow-sm shadow-violet-100">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-bold text-violet-950">Fun money left this month</span>
          <span className="text-sm text-violet-700">
            {formatMoney(Math.max(summary.left_cents, 0))} of {formatMoney(summary.discretionary_cents)} ·{' '}
            <strong className="text-violet-950">{summary.percent_left}%</strong>
          </span>
        </div>
        <div
          className="h-3 overflow-hidden rounded-full bg-violet-100"
          role="progressbar"
          aria-valuenow={summary.percent_left}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Fun money left this month"
        >
          <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${summary.percent_left}%` }} />
        </div>
      </div>
    </section>
  )
}
