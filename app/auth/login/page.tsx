'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowRightIcon, EnvelopeIcon, LockClosedIcon } from '@heroicons/react/24/outline'
import UgentLogo from '@/components/UgentLogo'
import { createClient } from '@/lib/supabase/client'

const ERROR_MESSAGES: Record<string, string> = {
  verification_failed: 'That verification link is invalid or expired.',
  auth_failed: 'Sign-in failed. Please try again.',
  email_unverified: 'Please confirm your email before signing in — check your inbox.',
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>
}

function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const searchParams = useSearchParams()
  const urlError = searchParams.get('error')
  const [error, setError] = useState<string | null>(
    urlError ? ERROR_MESSAGES[urlError] ?? 'Something went wrong. Please try again.' : null
  )
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      setError('Incorrect email or password.')
      setLoading(false)
      return
    }

    router.push('/curriculum')
    router.refresh()
  }

  async function handleGoogleSignIn() {
    setGoogleLoading(true)
    setError(null)

    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback?next=/curriculum` },
    })

    if (error) {
      setError(error.message)
      setGoogleLoading(false)
    }
  }

  // Deslop residuals (item 5): the login page joins the product's
  // character — warm paper canvas, serif display voice, restrained blue
  // (the submit is this screen's one filled primary), the governed icon
  // family. The old dark navy/glow theme and the "USMLE AI Platform"
  // tagline are retired. Auth behavior is unchanged.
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
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Welcome back</h1>
          <p className="mt-1.5 text-sm text-text-muted">Sign in to pick up where you left off</p>
        </div>

        {/* Card Form */}
        <div className="rounded-panel bg-background-primary p-6 shadow-card sm:p-8">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading || loading}
            className="pressable flex w-full items-center justify-center gap-2.5 rounded-full bg-sunken px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-neutral-200 disabled:opacity-50"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#9b9b9b" d="M23.52 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.57-5.17 3.57-8.66z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.08.72-2.46 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.94H1.28v3.1A12 12 0 0 0 12 24z" />
              <path fill="#FBBC05" d="M5.29 14.32A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.58.38-2.32V6.58H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.42z" />
              <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.94 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.28 6.58l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75z" />
            </svg>
            {googleLoading ? 'Redirecting...' : 'Continue with Google'}
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-hairline" />
            <span className="text-[10px] font-semibold uppercase tracking-widest text-text-subtle">or</span>
            <div className="h-px flex-1 bg-hairline" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-muted">
                Email Address
              </label>
              <div className="relative">
                <EnvelopeIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-subtle" strokeWidth={1.75} aria-hidden="true" />
                <input
                  id="login-email"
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

            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-muted">
                Password
              </label>
              <div className="relative">
                <LockClosedIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-subtle" strokeWidth={1.75} aria-hidden="true" />
                <input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-hairline bg-background-primary py-2.5 pl-10 pr-4 text-sm text-ink transition-colors placeholder:text-text-subtle focus:border-action focus:outline-none focus:ring-1 focus:ring-action"
                />
              </div>
            </div>

            <div className="-mt-2 text-right">
              <Link href="/auth/forgot-password" className="text-xs font-semibold text-action-deep hover:underline">
                Forgot password?
              </Link>
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="btn-primary mt-2 flex w-full items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign In'}
              <ArrowRightIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </form>

          <div className="mt-6 border-t border-hairline pt-6 text-center text-xs text-text-muted">
            Don&apos;t have an account?{' '}
            <Link href="/auth/signup" className="font-semibold text-action-deep hover:underline">
              Sign up free
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
