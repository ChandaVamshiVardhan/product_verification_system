import { Html5QrcodeScanner } from 'html5-qrcode'
import { useEffect, useRef } from 'react'

interface Props {
  onScan: (value: string) => void
  onClose: () => void
}

export default function BarcodeScanner({ onScan, onClose }: Props) {
  const mountedRef = useRef(false)

  useEffect(() => {
    if (mountedRef.current) return
    mountedRef.current = true

    const scanner = new Html5QrcodeScanner(
      'qr-reader',
      { fps: 10, qrbox: { width: 280, height: 180 }, rememberLastUsedCamera: true },
      false
    )

    scanner.render(
      (decodedText) => {
        onScan(decodedText.trim())
        scanner.clear().catch(() => {})
        onClose()
      },
      () => {} // suppress per-frame errors
    )

    return () => {
      scanner.clear().catch(() => {})
    }
  }, [onScan, onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm mx-4 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-blue-800 text-white">
          <span className="font-semibold">Scan Barcode / QR Code</span>
          <button onClick={onClose} className="text-blue-200 hover:text-white text-xl font-bold">
            ×
          </button>
        </div>
        <div id="qr-reader" className="w-full" />
        <p className="text-center text-sm text-gray-500 pb-4">
          Point camera at the product barcode
        </p>
      </div>
    </div>
  )
}
