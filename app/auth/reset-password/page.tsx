'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowRightIcon, LockClosedIcon } from '@heroicons/react/24/outline'
import UgentLogo from '@/components/UgentLogo'
import { createClient } from '@/lib/supabase/client'
import { validateNewPassword } from '@/lib/auth/password'

type Phase = 'checking' | 'ready' | 'invalid' | 'done'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [phase, setPhase] = useState<Phase>('checking')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // The emailed link goes through /auth/callback, which trades the code for a session.
  // No session here means the link was opened twice, expired, or never used.
  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => setPhase(data.user ? 'ready' : 'invalid'))
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const problem = validateNewPassword(password, confirm)
    if (problem) { setError(problem); return }

    setLoading(true)
    setError(null)
    const { error } = await createClient().auth.updateUser({ password })
    setLoading(false)

    if (error) { setError(error.message); return }
    setPhase('done')
    setTimeout(() => { router.push('/dashboard'); router.refresh() }, 1200)
  }

  // Auth re-theme: reset-password joins the identity shell login was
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
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Choose a new password</h1>
        </div>

        {/* Card Form */}
        <div className="rounded-panel bg-background-primary p-6 shadow-card sm:p-8">
          {phase === 'checking' && <p role="status" className="text-sm text-text-muted">Checking your link...</p>}

          {phase === 'invalid' && (
            <div role="alert" className="space-y-3 text-sm text-ink">
              <p>This reset link is invalid or has expired.</p>
              <Link href="/auth/forgot-password" className="inline-block font-semibold text-action-deep hover:underline">Request a new link</Link>
            </div>
          )}

          {phase === 'done' && <p role="status" className="text-sm text-ink">Password updated. Taking you to your dashboard...</p>}

          {phase === 'ready' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {(['password', 'confirm'] as const).map((field) => (
                <div key={field}>
                  <label htmlFor={field} className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-muted">
                    {field === 'password' ? 'New password' : 'Confirm new password'}
                  </label>
                  <div className="relative">
                    <LockClosedIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-subtle" strokeWidth={1.75} aria-hidden="true" />
                    <input
                      id={field}
                      type="password"
                      value={field === 'password' ? password : confirm}
                      onChange={(e) => (field === 'password' ? setPassword(e.target.value) : setConfirm(e.target.value))}
                      required
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-hairline bg-background-primary py-2.5 pl-10 pr-4 text-sm text-ink transition-colors placeholder:text-text-subtle focus:border-action focus:outline-none focus:ring-1 focus:ring-action"
                    />
                  </div>
                </div>
              ))}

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
                {loading ? 'Saving...' : 'Update password'}
                <ArrowRightIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
