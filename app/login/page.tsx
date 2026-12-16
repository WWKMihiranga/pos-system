'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { signIn, getSession } from 'next-auth/react';
import { AlertTriangle, Eye, EyeOff, Loader2, LogIn } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { getDefaultRouteForRole, isValidRole } from '@/lib/route-access';
// Hero art: the client's own logo plate (PLAN.md §15.1). Swap this one import for a
// self-hosted, credited Unsplash photo if the client picks one later.
import heroArt from '@/public/paradent-logo-dark.jpg';

const CHANNELS = [
  { label: 'Retail', dot: 'bg-retail' },
  { label: 'Wholesale', dot: 'bg-wholesale' },
  { label: 'Production', dot: 'bg-central' },
] as const;

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await signIn('credentials', {
        username: username.trim(),
        password,
        redirect: false,
      });

      if (res?.error || !res?.ok) {
        setError('Invalid username or password');
        setLoading(false);
        return;
      }

      // Check session role for intelligent role-based landing page
      const session = await getSession();
      const role = session?.user?.role;

      router.push(isValidRole(role) ? getDefaultRouteForRole(role) : '/login');
    } catch (err) {
      setError('An unexpected authentication error occurred');
      setLoading(false);
    }
  };

  const trackCapsLock = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(e.getModifierState?.('CapsLock') ?? false);
  };

  return (
    <div className="min-h-dvh bg-canvas flex flex-col lg:flex-row font-sans">
      {/* Brand panel: a band on phones/tablets, the left half on desktop. */}
      <div className="relative h-52 shrink-0 overflow-hidden bg-ink sm:h-64 lg:h-auto lg:w-1/2 xl:w-7/12 motion-safe:animate-[fade-in-up_400ms_var(--ease-out-quint)_both]">
        {/* Phones/tablets: the square art is sized and centred on the part of the band
            the form card doesn't cover, so the logo is never cropped. Desktop: full bleed. */}
        <div className="absolute left-1/2 top-[calc(50%-1.25rem)] aspect-square w-[min(100%,26rem)] -translate-x-1/2 -translate-y-1/2 sm:top-[calc(50%-1.75rem)] sm:[mask-image:linear-gradient(to_right,transparent,black_18%,black_82%,transparent)] lg:inset-0 lg:aspect-auto lg:w-full lg:translate-x-0 lg:translate-y-0 lg:[mask-image:none]">
          <Image
            src={heroArt}
            alt="Paradent Enterprises"
            fill
            priority
            placeholder="blur"
            quality={50}
            sizes="(min-width: 1280px) 58vw, (min-width: 1024px) 50vw, 26rem"
            className="object-cover object-center"
          />
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent lg:from-ink lg:via-ink/20 lg:to-ink/40" />
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-transparent via-transparent to-ink/60 lg:block" />

        <div className="absolute inset-x-0 bottom-0 hidden p-10 xl:p-14 lg:block">
          <p className="font-display text-3xl font-semibold leading-tight text-white xl:text-4xl">
            One counter for the
            <br />
            whole shop floor.
          </p>
          <ul className="mt-5 flex flex-wrap gap-2" aria-label="What this system runs">
            {CHANNELS.map((c) => (
              <li
                key={c.label}
                className="inline-flex h-8 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 text-xs font-medium text-chrome-200 backdrop-blur-sm"
              >
                <span className={`size-2 rounded-full ${c.dot}`} aria-hidden />
                {c.label}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Form panel */}
      <div className="relative flex flex-1 flex-col justify-between bg-canvas px-4 pb-6 sm:px-8 lg:bg-surface lg:px-12 lg:py-10">
        <div className="hidden lg:block" />

        <div className="stagger-rise -mt-10 w-full max-w-sm self-center rounded-2xl border border-border bg-surface p-6 shadow-float sm:-mt-14 sm:p-8 lg:mt-0 lg:rounded-none lg:border-0 lg:p-0 lg:shadow-none">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-text-tertiary">
              <span className="mr-2 inline-block h-3 w-1 rounded-full bg-brand align-[-1px]" aria-hidden />
              Paradent Enterprises
            </p>
            <h1 className="font-display text-2xl font-semibold text-text-primary">Paradent POS</h1>
            <p className="text-sm text-text-secondary">Enter your login credentials to continue</p>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-border border-l-[3px] border-l-danger bg-surface px-3 py-2.5 text-sm font-medium text-text-primary"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
                {error}
              </div>
            )}

            <div>
              <label htmlFor="login-username" className="mb-1.5 block text-xs font-medium text-text-secondary">
                Username
              </label>
              <Input
                id="login-username"
                name="username"
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter username"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="h-11"
                required
              />
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-xs font-medium text-text-secondary">
                Password
              </label>
              <div className="relative">
                <Input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  onKeyUp={trackCapsLock}
                  onKeyDown={trackCapsLock}
                  onBlur={() => setCapsLock(false)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  className="h-11 pr-12"
                  aria-describedby={capsLock ? 'login-caps' : undefined}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-text-tertiary hover:text-text-primary focus-visible:outline-2 focus-visible:outline-ink"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {capsLock && (
                <p id="login-caps" className="mt-1.5 flex items-center gap-1.5 text-xs text-text-secondary">
                  <span className="size-1.5 rounded-full bg-warn-dot" aria-hidden /> Caps Lock is on
                </p>
              )}
            </div>

            <Button type="submit" size="lg" disabled={loading} className="mt-2 w-full">
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin text-chrome-300" aria-hidden />
                  Authenticating...
                </>
              ) : (
                <>
                  <LogIn className="size-4 text-chrome-300" aria-hidden />
                  Sign In
                </>
              )}
            </Button>
          </form>
        </div>

        <div className="space-y-1 pt-8 text-center text-xs text-text-tertiary">
          <p>Paradent Enterprises &copy; {new Date().getFullYear()}</p>
          <p>
            Software by{' '}
            <a
              href="https://kallistiq.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-text-secondary underline-offset-2 hover:text-text-primary hover:underline"
            >
              Kallistiq
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
