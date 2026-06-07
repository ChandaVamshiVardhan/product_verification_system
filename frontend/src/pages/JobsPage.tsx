import { useEffect, useState } from 'react'
import { productsApi } from '../api'
import type { UploadJob } from '../types'

export default function JobsPage() {
  const [jobs, setJobs] = useState<UploadJob[]>([])
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<UploadJob | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const res = await productsApi.listUploadJobs()
      setJobs(res.jobs)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">Background Upload Jobs</h1>
      <div className="flex gap-6">
        <div className="w-1/2">
          <div className="bg-white rounded-lg border p-3">
            <div className="flex items-center justify-between mb-3">
              <div className="font-semibold">Recent Jobs</div>
              <button onClick={load} className="text-sm text-blue-600">Refresh</button>
            </div>
            {loading && <div className="text-sm text-gray-500">Loading…</div>}
            <ul>
              {jobs.map((j) => (
                <li key={j.id} className="py-2 border-t first:border-t-0">
                  <button className="w-full text-left" onClick={() => setSelected(j)}>
                    <div className="flex justify-between">
                      <div className="font-mono text-sm">{j.id}</div>
                      <div className="text-sm text-gray-600">{j.status}</div>
                    </div>
                    <div className="text-xs text-gray-500 mt-1">Processed: {j.meta.processed ?? j.meta.total_processed ?? 0} — Errors: {j.meta.errors ?? 0}</div>
                  </button>
                </li>
              ))}
              {jobs.length === 0 && !loading && <li className="text-sm text-gray-500">No jobs found</li>}
            </ul>
          </div>
        </div>

        <div className="w-1/2">
          <div className="bg-white rounded-lg border p-4">
            <div className="font-semibold mb-2">Job Details</div>
            {selected ? (
              <div className="text-sm text-gray-700">
                <div><strong>ID:</strong> <span className="font-mono">{selected.id}</span></div>
                <div><strong>Status:</strong> {selected.status}</div>
                <div><strong>Enqueued By:</strong> {selected.meta.enqueued_by ?? '—'}</div>
                <div><strong>Processed:</strong> {selected.meta.processed ?? selected.meta.total_processed ?? 0}</div>
                <div><strong>Errors:</strong> {selected.meta.errors ?? 0}</div>
                <div className="mt-3">
                  <button className="text-sm text-blue-600" onClick={async () => {
                    const fresh = await productsApi.getUploadJob(selected.id)
                    setSelected(fresh)
                    setJobs((s) => s.map((x) => x.id === fresh.id ? fresh : x))
                  }}>Refresh</button>
                </div>
              </div>
            ) : (
              <div className="text-sm text-gray-500">Select a job to view details</div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
