import { useEffect, useState } from 'react'
import { api } from '../api'
import AddExpenseForm from '../components/AddExpenseForm'
import BudgetForm from '../components/BudgetForm'
import CategoryChart from '../components/CategoryChart'
import ExpenseForm from '../components/ExpenseForm'
import ExpenseList from '../components/ExpenseList'
import JudyCard from '../components/JudyCard'
import JudyChat from '../components/JudyChat'
import SummaryCards from '../components/SummaryCards'
import { formatMoney, monthLabel, shiftMonth, thisMonth } from '../money'
import Commitments from '../components/Commitments'

// Second step of first-time setup: log what's been spent so far this month before the
// dashboard (and Judy's first take) appears. Rows are only saved when the user continues,
// and everything can be skipped: expenses can always be added from the dashboard later.
function ExpenseSetup({ budget, onBack, onDone }) {
  const necessitiesTotal = budget.necessities.reduce((sum, n) => sum + n.amount_cents, 0)
  const funMoney = budget.income_cents - necessitiesTotal
  const buttonClass =
    'h-12 rounded-xl border border-violet-200 bg-white px-6 font-bold text-violet-800 transition hover:bg-violet-100'

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1 rounded-3xl bg-white p-6 shadow-sm shadow-violet-100 sm:p-8">
        <h2 className="text-2xl font-extrabold tracking-tight text-violet-950">Now, what have you spent so far?</h2>
        <p className="text-violet-700">
          Add the fun purchases you&apos;ve made this month (boba, shopping, subscriptions) so Judy has something
          to judge. Nothing yet? Skip this and add expenses as they happen.
        </p>
      </div>

      <p className="rounded-2xl bg-violet-50 px-4 py-3 text-sm text-violet-800">
        You have <strong className="text-violet-950">{formatMoney(funMoney)}</strong> of fun money a month. Judy will
        be watching it.
      </p>

      <ExpenseForm
        alwaysOpen
        saveLabel="Save and show dashboard"
        onSaved={onDone}
        actions={
          <>
            <button type="button" onClick={onBack} className={buttonClass}>
              ← Back
            </button>
            <button type="button" onClick={onDone} className={buttonClass}>
              Skip for now
            </button>
          </>
        }
      />
    </div>
  )
}

// The logged-in home page. First visit: set up a budget. After that: the month's
// numbers, Judy's take and chat, adding and deleting expenses, and the spending breakdown.
export default function Dashboard({ user, onLogout }) {
  const firstName = user.name.split(' ')[0]
  const [budget, setBudget] = useState(undefined) // undefined = loading, null = not set up yet
  const [editing, setEditing] = useState(false)
  const [settingUp, setSettingUp] = useState(false) // true for all of first-time setup, so Back can return to step 1
  const [onboarding, setOnboarding] = useState(false) // step 2 of first-time setup: log spending so far
  const [month, setMonth] = useState(thisMonth())
  const [data, setData] = useState(null) // { summary, expenses } for `month`
  const [version, setVersion] = useState(0) // bump to reload after a change
  const [commitmentsVersion, setCommitmentsVersion] = useState(0) // bump when Judy saves or updates a commitment
  const [error, setError] = useState('')

  useEffect(() => {
    api('/budget')
      .then((res) => setBudget(res.budget))
      .catch((err) => setError(err.message))
  }, [])

  useEffect(() => {
    if (!budget) return
    let current = true
    Promise.all([api(`/summary?month=${month}`), api(`/expenses?month=${month}`)])
      .then(([summary, list]) => {
        if (current) setData({ month, summary, expenses: list.expenses })
      })
      .catch((err) => current && setError(err.message))
    return () => {
      current = false
    }
  }, [budget, month, version])

  const reload = () => setVersion((v) => v + 1)

  async function deleteExpense(expense) {
    setError('')
    try {
      await api(`/expenses/${expense.id}`, { method: 'DELETE' })
      reload()
    } catch (err) {
      setError(err.message)
    }
  }

  // Errors are thrown back to the row's edit form, which shows them next to the fields.
  async function updateExpense(expense, changes) {
    await api(`/expenses/${expense.id}`, { method: 'PUT', body: changes })
    reload()
  }

  function budgetSaved(saved) {
    // First-time setup continues to a second step instead of landing on an empty dashboard.
    if (budget === null || settingUp) {
      setSettingUp(true)
      setOnboarding(true)
    }
    setBudget(saved)
    setEditing(false)
    reload()
  }

  function finishOnboarding() {
    // Clear the stale (empty) data so the dashboard, and Judy's first take, waits for
    // fresh numbers instead of commenting on an empty month and then again right after.
    setData(null)
    setOnboarding(false)
    setSettingUp(false)
    reload()
  }

  function backToBudget() {
    setOnboarding(false)
    setEditing(true)
  }

  // The logo goes "home": the dashboard for this month, with any open budget edit closed.
  // First-time setup isn't skipped, since there's no dashboard to show until it's done.
  function goHome(event) {
    event.preventDefault()
    if (!settingUp) {
      setEditing(false)
      setMonth(thisMonth())
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const showingCurrent = data?.month === month

  return (
    <div className="min-h-screen bg-violet-50">
      <header className="border-b border-violet-100 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <a
            href="/"
            onClick={goHome}
            className="rounded-lg text-lg font-extrabold tracking-tight text-violet-950 transition hover:text-violet-700"
          >
            Judgmental Judy
          </a>
          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-violet-700 sm:inline">{user.email}</span>
            <button
              type="button"
              onClick={onLogout}
              className="h-10 rounded-xl border border-violet-200 px-4 text-sm font-bold text-violet-800 transition hover:bg-violet-100"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <h1 className="text-4xl font-extrabold tracking-tight text-violet-950">Hi, {firstName}.</h1>
            <p className="text-lg text-violet-700">Judy is ready to look at your spending. Brace yourself.</p>
          </div>
          {budget && !editing && !onboarding && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-xl border border-violet-200 bg-white">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => setMonth((m) => shiftMonth(m, -1))}
                  className="h-10 w-10 rounded-l-xl text-violet-700 hover:bg-violet-50"
                >
                  ‹
                </button>
                <span className="min-w-36 px-2 text-center text-sm font-bold text-violet-950" aria-live="polite">
                  {monthLabel(month)}
                </span>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => setMonth((m) => shiftMonth(m, 1))}
                  disabled={month >= thisMonth()}
                  className="h-10 w-10 rounded-r-xl text-violet-700 hover:bg-violet-50 disabled:opacity-30"
                >
                  ›
                </button>
              </div>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="h-10 rounded-xl border border-violet-200 bg-white px-4 text-sm font-bold text-violet-800 transition hover:bg-violet-100"
              >
                Edit monthly budget
              </button>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {error}
          </p>
        )}

        {budget === undefined && !error && <p className="text-violet-700">Loading your budget…</p>}

        {(budget === null || editing) && (
          <div className="max-w-2xl">
            <BudgetForm budget={budget} onSaved={budgetSaved} onCancel={
                editing
                  ? () => {
                      setEditing(false)
                      if (settingUp) setOnboarding(true) // cancelling a Back from step 2 returns to step 2
                    }
                  : null
              } />
          </div>
        )}

        {/* Stays mounted (just hidden) while the budget form is shown again via Back, so rows typed here survive. */}
        {settingUp && budget && (
          <div className={onboarding && !editing ? '' : 'hidden'}>
            <ExpenseSetup budget={budget} onBack={backToBudget} onDone={finishOnboarding} />
          </div>
        )}

        {budget && !editing && !onboarding && data && (
          <div className={`flex flex-col gap-8 transition-opacity ${showingCurrent ? '' : 'opacity-60'}`}>
            <JudyCard month={month} version={version} />
            <Commitments key={commitmentsVersion} />
            <SummaryCards summary={data.summary} budget={budget} onEditBudget={() => setEditing(true)} />
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
              <div className="flex flex-col gap-6">
                <AddExpenseForm onAdded={reload} />
                <ExpenseList expenses={data.expenses} onDelete={deleteExpense} onUpdate={updateExpense} />
              </div>
              <CategoryChart byCategory={data.summary.by_category} spentCents={data.summary.spent_cents} />
            </div>
            <JudyChat month={month} onCommitmentsChanged={() => setCommitmentsVersion((v) => v + 1)} />
          </div>
        )}
      </main>
    </div>
  )
}