
import { useEffect, useState } from 'react'
import { api } from '../api'

export default function Commitments() {
  const [commitments, setCommitments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updatingId, setUpdatingId] = useState(null)

  async function loadCommitments() {
    setError('')
    try {
      const data = await api('/commitments')
      setCommitments(data.commitments)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function updateCommitment(id, status) {
    setError('')
    setUpdatingId(id)

    try {
      await api(`/commitments/${id}`, {
        method: 'PATCH',
        body: { status },
      })

      await loadCommitments()
    } catch (err) {
      setError(err.message)
    } finally {
      setUpdatingId(null)
    }
  }

  useEffect(() => {
    loadCommitments()
  }, [])

  return (
    <section className="rounded-2xl border border-violet-200 bg-white p-6 shadow-sm shadow-violet-100">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-extrabold text-violet-950">
          Your commitments
        </h2>

        <button
          type="button"
          onClick={loadCommitments}
          disabled={updatingId !== null}
          className="text-sm font-bold text-violet-700 hover:text-violet-950 disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      {loading && (
        <p className="text-sm text-violet-600">
          Loading commitments…
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      )}

      {!loading && !error && commitments.length === 0 && (
        <p className="text-sm text-violet-600">
          No open commitments. Judy is keeping an eye out.
        </p>
      )}

      {commitments.length > 0 && (
        <ul className="flex flex-col gap-4">
          {commitments.map((item) => (
            <li
              key={item.id}
              className="flex items-start gap-3"
            >
              <span aria-hidden="true">🎯</span>

              <div className="min-w-0 flex-1">
                <p className="font-medium text-violet-950">
                  {item.description}
                </p>

                {item.due_date && (
                  <p className="text-xs text-violet-500">
                    Due: {item.due_date}
                  </p>
                )}

                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={updatingId !== null}
                    onClick={() =>
                      updateCommitment(item.id, 'completed')
                    }
                    className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-200 disabled:opacity-50"
                  >
                    {updatingId === item.id
                      ? 'Saving…'
                      : 'Completed'}
                  </button>

                  <button
                    type="button"
                    disabled={updatingId !== null}
                    onClick={() =>
                      updateCommitment(item.id, 'abandoned')
                    }
                    className="rounded-lg bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-200 disabled:opacity-50"
                  >
                    Abandoned
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
