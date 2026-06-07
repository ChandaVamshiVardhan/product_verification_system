import { useCallback, useRef, useState } from 'react'
import Webcam from 'react-webcam'

interface Props {
  onCapture: (blob: Blob, previewUrl: string) => void
  onClose: () => void
}

export default function CameraCapture({ onCapture, onClose }: Props) {
  const webcamRef = useRef<Webcam>(null)
  const [preview, setPreview] = useState<string | null>(null)

  const capture = useCallback(() => {
    const src = webcamRef.current?.getScreenshot()
    if (src) setPreview(src)
  }, [])

  const confirm = async () => {
    if (!preview) return
    const res = await fetch(preview)
    const blob = await res.blob()
    onCapture(blob, preview)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm mx-4 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-blue-800 text-white">
          <span className="font-semibold">Capture Product Photo</span>
          <button onClick={onClose} className="text-blue-200 hover:text-white text-xl font-bold">
            ×
          </button>
        </div>

        <div className="p-4">
          {preview ? (
            <img src={preview} alt="preview" className="w-full rounded-lg mb-4" />
          ) : (
            <Webcam
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              videoConstraints={{ facingMode: { ideal: 'environment' } }}
              className="w-full rounded-lg"
            />
          )}

          <div className="flex gap-3 mt-2">
            {preview ? (
              <>
                <button
                  onClick={() => setPreview(null)}
                  className="flex-1 py-2.5 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50"
                >
                  Retake
                </button>
                <button
                  onClick={confirm}
                  className="flex-1 py-2.5 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-600"
                >
                  Use Photo
                </button>
              </>
            ) : (
              <button
                onClick={capture}
                className="flex-1 py-3 bg-blue-700 text-white rounded-lg font-medium hover:bg-blue-600"
              >
                📷 Take Photo
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
