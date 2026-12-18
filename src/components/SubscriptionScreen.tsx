import { useState } from 'react'
import { ArrowLeft, Cloud, Shield, Zap, Loader2, Check } from 'lucide-react'
import { redirectToCheckout } from '../lib/stripe'
import { track, AnalyticsEvents } from '../lib/mixpanel'

const STRIPE_PRICE_ID = import.meta.env.VITE_STRIPE_PRICE_ID

interface SubscriptionScreenProps {
  userId: string
  onBack: () => void
}

export function SubscriptionScreen({ userId, onBack }: SubscriptionScreenProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleUpgrade = async () => {
    if (!STRIPE_PRICE_ID) {
      setError('Payment is not configured. Please try again later.')
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      track(AnalyticsEvents.UPGRADE_CLICKED, { source: 'subscription_screen' })
      await redirectToCheckout(userId, STRIPE_PRICE_ID)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Please try again.'
      setError(message)
      setIsLoading(false)
    }
  }

  return (
    <div
      className="h-screen flex flex-col"
      style={{ backgroundColor: 'hsl(var(--color-bg-primary))' }}
    >
      {/* Back button */}
      <div className="px-5 py-4">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-medium transition-fast hover:opacity-80"
          style={{ color: 'hsl(var(--color-text-secondary))' }}
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
      </div>

      {/* Centered content */}
      <div className="flex-1 flex items-center justify-center px-5">
        <div className="w-full max-w-sm">
          {/* Logo mark */}
          <div className="flex justify-center mb-6">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center"
              style={{ backgroundColor: 'hsl(var(--color-bg-tertiary))' }}
            >
              <Cloud
                className="w-6 h-6"
                style={{ color: 'hsl(var(--color-accent))' }}
              />
            </div>
          </div>

          {/* Heading */}
          <h1
            className="text-2xl font-bold text-center mb-1"
            style={{ color: 'hsl(var(--color-text-primary))' }}
          >
            Upgrade to Pro
          </h1>
          <p
            className="text-sm text-center mb-8"
            style={{ color: 'hsl(var(--color-text-secondary))' }}
          >
            Sync your notes across all your devices
          </p>

          {/* Features list */}
          <div
            className="rounded-xl p-4 mb-6"
            style={{ backgroundColor: 'hsl(var(--color-bg-secondary))' }}
          >
            <ul className="space-y-3">
              <FeatureItem
                icon={<Cloud className="w-4 h-4" />}
                text="Sync across unlimited devices"
              />
              <FeatureItem
                icon={<Shield className="w-4 h-4" />}
                text="Automatic cloud backup"
              />
              <FeatureItem
                icon={<Zap className="w-4 h-4" />}
                text="Access notes from anywhere"
              />
              <FeatureItem
                icon={<Check className="w-4 h-4" />}
                text="Priority support"
              />
            </ul>
          </div>

          {/* Error message */}
          {error && (
            <p
              className="text-sm px-1 mb-3"
              style={{ color: 'hsl(var(--color-error))' }}
            >
              {error}
            </p>
          )}

          {/* Upgrade button */}
          <button
            onClick={handleUpgrade}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold transition-fast hover:opacity-90 disabled:opacity-60"
            style={{
              backgroundColor: 'hsl(var(--color-accent))',
              color: 'hsl(var(--color-bg-primary))',
            }}
          >
            {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            Upgrade for $5/month
          </button>

          {/* Skip / Maybe later */}
          <button
            onClick={onBack}
            disabled={isLoading}
            className="w-full px-4 py-3 mt-3 text-sm font-medium transition-fast hover:opacity-80 disabled:opacity-60"
            style={{ color: 'hsl(var(--color-text-secondary))' }}
          >
            Maybe later
          </button>
        </div>
      </div>
    </div>
  )
}

function FeatureItem({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <li className="flex items-center gap-3">
      <span
        className="flex-shrink-0"
        style={{ color: 'hsl(var(--color-success))' }}
      >
        {icon}
      </span>
      <span
        className="text-sm"
        style={{ color: 'hsl(var(--color-text-primary))' }}
      >
        {text}
      </span>
    </li>
  )
}
