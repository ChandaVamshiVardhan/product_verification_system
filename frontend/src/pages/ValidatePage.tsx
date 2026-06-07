import { FormEvent, useState } from 'react'
import { validationApi } from '../api'
import BarcodeScanner from '../components/BarcodeScanner'
import CameraCapture from '../components/CameraCapture'
import type { ValidationResult } from '../types'

export default function ValidatePage() {
  const [wid, setWid] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ValidationResult | null>(null)
  const [error, setError] = useState('')
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null)
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null)
  const [showScanner, setShowScanner] = useState(false)
  const [showCamera, setShowCamera] = useState(false)

  const reset = () => {
    setWid('')
    setResult(null)
    setError('')
    setCapturedBlob(null)
    setCapturedPreview(null)
  }

  const handleScan = (value: string) => {
    setWid(value)
    setShowScanner(false)
  }

  const handleCapture = (blob: Blob, preview: string) => {
    setCapturedBlob(blob)
    setCapturedPreview(preview)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!wid.trim()) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const data = await validationApi.validate(wid.trim(), capturedBlob ?? undefined)
      setResult(data)
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Validation failed. Check the WID and try again.')
    } finally {
      setLoading(false)
    }
  }

  const aiMatchBadge = (status?: string | null) => {
    if (!status) return null
    const styles: Record<string, string> = {
      MATCH: 'bg-green-100 text-green-800 border-green-200',
      MISMATCH: 'bg-red-100 text-red-800 border-red-200',
      UNABLE_TO_EXTRACT: 'bg-gray-100 text-gray-600 border-gray-200',
    }
    const labels: Record<string, string> = {
      MATCH: '✓ AI Verified – Dates Match',
      MISMATCH: '⚠ AI Detected Date Mismatch',
      UNABLE_TO_EXTRACT: '~ AI Could Not Extract Dates',
    }
    return (
      <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${styles[status] ?? ''}`}>
        {labels[status] ?? status}
      </span>
    )
  }

  return (
    <div className="max-w-lg mx-auto">
      {/* Scanner / Camera modals */}
      {showScanner && <BarcodeScanner onScan={handleScan} onClose={() => setShowScanner(false)} />}
      {showCamera && (
        <CameraCapture
          onCapture={handleCapture}
          onClose={() => setShowCamera(false)}
        />
      )}

      <h1 className="text-2xl font-bold text-gray-900 mb-1">Product Validation</h1>
      <p className="text-gray-500 text-sm mb-6">Scan or enter a Warehouse ID to verify product details</p>

      {!result ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* WID input */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Warehouse ID (WID)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={wid}
                onChange={(e) => setWid(e.target.value)}
                placeholder="e.g. WH-001-A"
                className="flex-1 border border-gray-300 rounded-lg px-3 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
              <button
                type="button"
                onClick={() => setShowScanner(true)}
                className="px-4 py-3 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-lg text-xl transition-colors"
                title="Scan barcode"
              >
                📷
              </button>
            </div>
          </div>

          {/* Photo capture */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Product Photo <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            {capturedPreview ? (
              <div className="relative">
                <img
                  src={capturedPreview}
                  alt="Captured product"
                  className="w-full rounded-xl border border-gray-200 object-cover max-h-48"
                />
                <button
                  type="button"
                  onClick={() => { setCapturedBlob(null); setCapturedPreview(null) }}
                  className="absolute top-2 right-2 bg-white/80 hover:bg-white text-red-500 rounded-full w-7 h-7 flex items-center justify-center text-sm font-bold shadow"
                >
                  ×
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowCamera(true)}
                className="w-full border-2 border-dashed border-gray-300 hover:border-blue-400 rounded-xl py-8 text-gray-400 hover:text-blue-500 transition-colors"
              >
                <div className="text-3xl mb-1">📷</div>
                <div className="text-sm">Tap to capture product photo</div>
              </button>
            )}
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !wid.trim()}
            className="w-full bg-blue-700 hover:bg-blue-600 disabled:bg-blue-400 text-white font-semibold py-4 rounded-xl text-base transition-colors"
          >
            {loading ? 'Verifying…' : 'Verify Product'}
          </button>
        </form>
      ) : (
        /* Result card */
        <div className="space-y-4">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="bg-green-600 px-5 py-4 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-lg font-bold">✓ Product Found</div>
                  <div className="text-green-100 text-sm mt-0.5">WID: {result.product.wid}</div>
                </div>
                {result.ai_result && aiMatchBadge(result.ai_result.match_status)}
              </div>
            </div>

            <div className="p-5 space-y-3">
              <Field label="EAN / Barcode" value={result.product.ean} mono />
              <Field label="Manufacturing Date" value={result.product.manufacturing_date} />
              <Field label="Expiry Date" value={result.product.expiry_date} highlight={isExpiringSoon(result.product.expiry_date)} />
            </div>

            {result.image_url && (
              <div className="px-5 pb-5">
                <p className="text-xs text-gray-500 mb-1.5">Captured Photo</p>
                <img
                  src={result.image_url}
                  alt="Product"
                  className="w-full rounded-xl border border-gray-200 object-cover max-h-48"
                />
              </div>
            )}

            {result.ai_result && result.ai_result.match_status !== 'UNABLE_TO_EXTRACT' && (
              <div className="mx-5 mb-5 bg-gray-50 rounded-xl p-4 border border-gray-200">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                  AI Extracted from Image
                </p>
                <div className="space-y-1.5">
                  <Field label="Mfg Date (extracted)" value={result.ai_result.manufacturing_date ?? '–'} />
                  <Field label="Expiry Date (extracted)" value={result.ai_result.expiry_date ?? '–'} />
                </div>
              </div>
            )}

            <div className="px-5 pb-5 text-xs text-gray-400">
              Verified by <span className="font-medium text-gray-600">{result.verified_by}</span> at{' '}
              {new Date(result.verified_at).toLocaleString()}
            </div>
          </div>

          <button
            onClick={reset}
            className="w-full py-3 border-2 border-blue-700 text-blue-700 font-semibold rounded-xl hover:bg-blue-50 transition-colors"
          >
            Verify Another Product
          </button>
        </div>
      )}
    </div>
  )
}

function Field({
  label,
  value,
  mono,
  highlight,
}: {
  label: string
  value: string
  mono?: boolean
  highlight?: boolean
}) {
  return (
    <div className="flex justify-between items-center py-1.5 border-b border-gray-100 last:border-0">
      <span className="text-sm text-gray-500">{label}</span>
      <span className={`text-sm font-semibold ${mono ? 'font-mono' : ''} ${highlight ? 'text-amber-600' : 'text-gray-800'}`}>
        {value}
      </span>
    </div>
  )
}

function isExpiringSoon(dateStr: string): boolean {
  const exp = new Date(dateStr)
  const now = new Date()
  const diffDays = (exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
  return diffDays < 90
}
