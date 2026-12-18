import { useState } from 'react'
import { Loader2 } from 'lucide-react'

interface PaywallModalProps {
  isOpen: boolean
  onClose: () => void
  onUpgrade: () => void | Promise<void>
}

export function PaywallModal({ isOpen, onClose, onUpgrade }: PaywallModalProps) {
  const [isLoading, setIsLoading] = useState(false)

  if (!isOpen) return null

  const handleUpgrade = async () => {
    setIsLoading(true)
    try {
      await onUpgrade()
    } catch {
      setIsLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-lg shadow-2xl p-6"
        onClick={e => e.stopPropagation()}
      >
        <div className="text-center">
          <div className="text-4xl mb-4">☁️</div>
          <h2 className="text-xl font-semibold text-gray-800 mb-2">
            Upgrade to Pro
          </h2>
          <p className="text-gray-600 mb-6">
            Sync your notes across all your devices with JotApp Pro
          </p>

          <div className="bg-yellow-50 rounded-lg p-4 mb-6">
            <ul className="text-left space-y-2">
              <li className="flex items-center gap-2">
                <CheckIcon />
                <span>Sync across unlimited devices</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckIcon />
                <span>Access notes from anywhere</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckIcon />
                <span>Automatic cloud backup</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckIcon />
                <span>Priority support</span>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <button
              onClick={handleUpgrade}
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-yellow-400 hover:bg-yellow-500 text-yellow-900 font-medium rounded-md transition-colors disabled:opacity-60"
            >
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {isLoading ? 'Redirecting...' : 'Upgrade for $5/month'}
            </button>
            <button
              onClick={onClose}
              disabled={isLoading}
              className="w-full px-4 py-3 text-gray-600 hover:text-gray-800 transition-colors disabled:opacity-60"
            >
              Maybe later
            </button>
          </div>
        </div>

        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  )
}

function CheckIcon() {
  return (
    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
  )
}
