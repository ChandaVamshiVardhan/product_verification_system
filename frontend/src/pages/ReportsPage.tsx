import { FormEvent, useState } from 'react'
import { reportsApi } from '../api'
import type { ReportResponse } from '../types'

const today = new Date().toISOString().split('T')[0]
const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]

export default function ReportsPage() {
  const [startDate, setStartDate] = useState(thirtyDaysAgo)
  const [endDate, setEndDate] = useState(today)
  const [loading, setLoading] = useState(false)
  const [report, setReport] = useState<ReportResponse | null>(null)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)

  const fetchReport = async (p = 1) => {
    setLoading(true)
    setError('')
    try {
      const data = await reportsApi.get(startDate, endDate, p)
      setReport(data)
      setPage(p)
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to generate report.')
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    fetchReport(1)
  }

  const downloadUrl = reportsApi.downloadUrl(startDate, endDate)

  const aiMatchBadge = (match: string | null) => {
    if (!match) return <span className="text-gray-300">–</span>
    const styles: Record<string, string> = {
      MATCH: 'text-green-600',
      MISMATCH: 'text-red-600 font-semibold',
      UNABLE_TO_EXTRACT: 'text-gray-400',
    }
    const labels: Record<string, string> = {
      MATCH: '✓ Match',
      MISMATCH: '⚠ Mismatch',
      UNABLE_TO_EXTRACT: '~ N/A',
    }
    return <span className={`text-xs ${styles[match] ?? ''}`}>{labels[match] ?? match}</span>
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Verification Reports</h1>
          <p className="text-gray-500 text-sm mt-0.5">Audit all product validation events</p>
        </div>
        {report && (
          <a
            href={downloadUrl}
            className="bg-green-600 hover:bg-green-500 text-white text-sm px-4 py-2 rounded-lg font-medium transition-colors"
          >
            ↓ Download CSV
          </a>
        )}
      </div>

      {/* Filters */}
      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
        <div className="flex flex-wrap gap-4 items-end">
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              max={endDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">End Date</label>
            <input
              type="date"
              value={endDate}
              min={startDate}
              max={today}
              onChange={(e) => setEndDate(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="bg-blue-700 hover:bg-blue-600 disabled:bg-blue-400 text-white px-6 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            {loading ? 'Loading…' : 'Generate Report'}
          </button>
        </div>
      </form>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700 mb-4">
          {error}
        </div>
      )}

      {report && (
        <>
          <div className="text-sm text-gray-500 mb-3">
            <span className="font-semibold text-gray-800">{report.total.toLocaleString()}</span> events
            {report.total > 0 && ` · Page ${page} of ${report.pages}`}
          </div>

          {report.data.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <div className="text-4xl mb-2">📋</div>
              No verification events found in this date range.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-gray-200">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    {['WID', 'EAN', 'Mfg Date', 'Exp Date', 'Verified By', 'Verified At', 'Photo', 'AI Check'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {report.data.map((row) => (
                    <tr key={row.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono text-xs text-gray-700">{row.wid}</td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-500">{row.ean ?? '–'}</td>
                      <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">{row.manufacturing_date ?? '–'}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <span className={isExpired(row.expiry_date) ? 'text-red-600 font-semibold' : 'text-gray-600'}>
                          {row.expiry_date ?? '–'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-700">{row.verified_by}</td>
                      <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                        {new Date(row.verified_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-center text-xs">
                        {row.has_image ? '📷' : <span className="text-gray-300">–</span>}
                      </td>
                      <td className="px-4 py-3">{aiMatchBadge(row.ai_match)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {report.pages > 1 && (
            <div className="flex justify-center items-center gap-3 mt-4">
              <button
                onClick={() => fetchReport(page - 1)}
                disabled={page <= 1 || loading}
                className="px-4 py-2 border rounded-lg text-sm disabled:opacity-40 hover:bg-gray-50"
              >
                ← Prev
              </button>
              <span className="text-sm text-gray-500">
                {page} / {report.pages}
              </span>
              <button
                onClick={() => fetchReport(page + 1)}
                disabled={page >= report.pages || loading}
                className="px-4 py-2 border rounded-lg text-sm disabled:opacity-40 hover:bg-gray-50"
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function isExpired(dateStr: string | null): boolean {
  if (!dateStr) return false
  return new Date(dateStr) < new Date()
}
