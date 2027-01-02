'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRightIcon, EnvelopeIcon } from '@heroicons/react/24/outline'
import UgentLogo from '@/components/UgentLogo'
import { createClient } from '@/lib/supabase/client'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const supabase = createClient()
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}/auth/callback?next=/auth/reset-password`,
    })

    setLoading(false)
    // Rate limiting is the only error worth surfacing; anything else gets the same neutral
    // answer so the form never reveals whether an address has an account.
    if (error?.status === 429) {
      setError('Too many requests. Wait a minute and try again.')
      return
    }
    setSent(true)
  }

  // Auth re-theme: forgot-password joins the identity shell login was
  // rebuilt onto in PR #26 and signup in PR #27: warm paper canvas,
  // UgentLogo + Newsreader serif headings, governed Heroicons, the
  // submit as the screen's one filled primary. The retired dark
  // slate/cyan theme is gone. Auth behavior is unchanged.
  return (
    <div className="flex min-h-screen items-center justify-center bg-background-secondary p-4 font-sans text-ink">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="mb-8 text-center">
          <Link href="/" className="group mb-5 inline-flex items-center gap-3">
            <UgentLogo className="h-11 w-11" />
            <span className="text-left font-display text-[28px] font-semibold leading-none tracking-tight text-ink">
              Ugent
            </span>
          </Link>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Reset your password</h1>
          <p className="mt-1.5 text-sm text-text-muted">We will email you a link to choose a new one</p>
        </div>

        {/* Card Form */}
        <div className="rounded-panel bg-background-primary p-6 shadow-card sm:p-8">
          {sent ? (
            <div role="status" className="space-y-3 text-sm text-ink">
              <p>If an account exists for <span className="font-semibold">{email}</span>, a reset link is on its way.</p>
              <p className="text-text-muted">It can take a minute. Check spam if it does not show up.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="forgot-email" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-muted">
                  Email Address
                </label>
                <div className="relative">
                  <EnvelopeIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-subtle" strokeWidth={1.75} aria-hidden="true" />
                  <input
                    id="forgot-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    placeholder="student@med.edu"
                    className="w-full rounded-lg border border-hairline bg-background-primary py-2.5 pl-10 pr-4 text-sm text-ink transition-colors placeholder:text-text-subtle focus:border-action focus:outline-none focus:ring-1 focus:ring-action"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-primary mt-2 flex w-full items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? 'Sending...' : 'Send reset link'}
                <ArrowRightIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-hairline pt-6 text-center text-xs text-text-muted">
            <Link href="/auth/login" className="font-semibold text-action-deep hover:underline">
              Back to sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
