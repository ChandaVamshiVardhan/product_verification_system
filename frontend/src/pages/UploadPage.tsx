import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react'
import { productsApi } from '../api'
import type { UploadResponse, UploadJob } from '../types'
import { useAuth } from '../context/AuthContext'
import JobsPage from './JobsPage'

export default function UploadPage() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<UploadResponse | null>(null)
  const [error, setError] = useState('')
  const [background, setBackground] = useState(false)
  const [jobId, setJobId] = useState<string | null>(null)
  const [jobStatus, setJobStatus] = useState<UploadJob | null>(null)
  const { isAdmin } = useAuth()

  const pickFile = (f: File) => {
    setFile(f)
    setResult(null)
    setError('')
  }

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) pickFile(e.target.files[0])
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const f = e.dataTransfer.files?.[0]
    if (f) pickFile(f)
  }

  const upload = async () => {
    if (!file) return
    setLoading(true)
    setError('')
    setResult(null)
    setJobId(null)
    setJobStatus(null)
    try {
      if (background) {
        const data = await productsApi.uploadBackground(file)
        setJobId(data.job_id)
      } else {
        const data = await productsApi.upload(file)
        setResult(data)
        setFile(null)
        if (inputRef.current) inputRef.current.value = ''
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Upload failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let timer: number | undefined
    if (jobId) {
      const poll = async () => {
        try {
          const j = await productsApi.getUploadJob(jobId)
          setJobStatus(j)
        } catch {
          // ignore poll failures
        }
        timer = window.setTimeout(poll, 3000)
      }
      poll()
    }
    return () => {
      if (timer) window.clearTimeout(timer)
    }
  }, [jobId])

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Bulk CSV Upload</h1>
      <p className="text-gray-500 text-sm mb-6">
        Upload a CSV file with columns: <span className="font-mono text-blue-700">WID, EAN, Manufacturing_Date, Expiry_Date</span>
      </p>

      {/* Drop zone */}
      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
          dragging ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-blue-400 hover:bg-gray-50'
        }`}
      >
        <div className="text-4xl mb-3">📂</div>
        <p className="text-gray-600 font-medium">
          {file ? file.name : 'Drop CSV here or click to browse'}
        </p>
        {file && (
          <p className="text-sm text-gray-400 mt-1">
            {(file.size / 1024 / 1024).toFixed(2)} MB
          </p>
        )}
        <input ref={inputRef} type="file" accept=".csv" className="hidden" onChange={onInputChange} />
      </div>

      {file && (
        <div className="mt-4 grid grid-cols-1 gap-3">
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={background} onChange={(e) => setBackground(e.target.checked)} />
            Enqueue background ingestion (Redis + RQ)
          </label>
          <button
            onClick={upload}
            disabled={loading}
            className="w-full bg-blue-700 hover:bg-blue-600 disabled:bg-blue-400 text-white font-semibold py-3 rounded-lg transition-colors"
          >
            {loading ? (background ? 'Enqueuing…' : 'Uploading & Processing…') : (background ? 'Enqueue Background Import' : 'Upload & Import')}
          </button>
        </div>
      )}

      {jobId && (
        <div className="mt-4 bg-yellow-50 border border-yellow-200 rounded-xl p-4">
          <h3 className="font-semibold text-yellow-800">Background Job Enqueued</h3>
          <p className="text-sm text-yellow-700 mt-1">Job ID: <span className="font-mono text-xs">{jobId}</span></p>
          <div className="mt-2 text-sm text-gray-700">
            Status: <strong className="capitalize">{jobStatus?.status || 'queued'}</strong>
            {jobStatus?.meta?.processed != null && (
              <span className="ml-3">Processed: {jobStatus.meta.processed.toLocaleString()}</span>
            )}
            {jobStatus?.meta?.total_processed != null && (
              <span className="ml-3">Total: {jobStatus.meta.total_processed.toLocaleString()}</span>
            )}
            {jobStatus?.meta?.errors != null && (
              <span className="ml-3">Errors: {jobStatus.meta.errors}</span>
            )}
          </div>
        </div>
      )}

      {loading && (
        <div className="mt-4 bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-sm text-blue-700">
          Processing large files may take a moment. Records are imported in batches of 10,000.
        </div>
      )}

      {error && (
        <div className="mt-4 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {result && (
        <div className="mt-4 bg-green-50 border border-green-200 rounded-xl p-5">
          <h2 className="font-semibold text-green-800 mb-3">Import Complete</h2>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Records Processed" value={result.total_processed} color="text-green-700" />
            <Stat label="Rows Skipped" value={result.errors} color={result.errors > 0 ? 'text-amber-600' : 'text-gray-600'} />
          </div>
          <p className="mt-3 text-sm text-green-700">{result.message}</p>
        </div>
      )}

      {/* Format reference */}
      <div className="mt-8 bg-gray-50 rounded-xl p-5 border border-gray-200">
        <h3 className="font-semibold text-gray-700 mb-3">Expected CSV Format</h3>
        <div className="overflow-x-auto">
          <table className="text-sm w-full">
            <thead>
              <tr className="bg-gray-200">
                {['WID', 'EAN', 'Manufacturing_Date', 'Expiry_Date'].map((h) => (
                  <th key={h} className="px-3 py-2 text-left font-mono">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-gray-200">
                <td className="px-3 py-2 font-mono text-gray-500">WH-001-A</td>
                <td className="px-3 py-2 font-mono text-gray-500">8901234567890</td>
                <td className="px-3 py-2 font-mono text-gray-500">2024-01-15</td>
                <td className="px-3 py-2 font-mono text-gray-500">2026-01-15</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-400 mt-2">
          Dates must be in YYYY-MM-DD format. WID must be unique per item.
          Existing WIDs will be updated (upsert).
        </p>
      </div>

      {isAdmin && (
        <div className="mt-10">
          <JobsPage />
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-white rounded-lg p-3 border border-green-100">
      <div className={`text-2xl font-bold ${color}`}>{value.toLocaleString()}</div>
      <div className="text-xs text-gray-500 mt-0.5">{label}</div>
    </div>
  )
}
