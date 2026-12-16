'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { signIn, getSession } from 'next-auth/react';
import { Button } from '@/components/ui/Button';
import { getDefaultRouteForRole, isValidRole } from '@/lib/route-access';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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

  return (
    <div className="min-h-screen bg-canvas flex select-none font-sans">
      {/* Full-bleed Hero Panel with Gradient Overlays — Left side */}
      <div className="hidden lg:block relative w-1/2 xl:w-7/12 bg-zinc-950 overflow-hidden">
        <img
          src="/paradent-logo-grey.jpg"
          alt="Paradent Enterprises"
          className="absolute inset-0 w-full h-full object-cover"
        />
        {/* Dark Vignette & Edge Gradient Overlays */}
        <div className="absolute inset-0 bg-gradient-to-r from-zinc-950/40 via-transparent to-zinc-950/90 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/80 via-transparent to-zinc-950/40 pointer-events-none" />
      </div>

      {/* Form Panel — Right side */}
      <div className="flex-1 flex flex-col justify-between p-8 sm:p-12 bg-surface border-l border-border">
        <div />

        <div className="w-full max-w-sm mx-auto space-y-6">
          {/* Logo & Header */}
          <div className="text-center space-y-2">
            <img
              src="/paradent-logo-grey.jpg"
              alt="Paradent Logo"
              className="w-16 h-16 mx-auto rounded-lg object-cover border border-border shadow-sm"
            />
            <h1 className="text-xl font-semibold text-text-primary">Paradent POS</h1>
            <p className="text-xs text-text-secondary">Enter your login credentials to continue</p>
          </div>

          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-4 pt-2">
            {error && (
              <div className="p-3 bg-danger-soft border border-danger-soft-border rounded-md text-xs text-danger font-medium text-center">
                {error}
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1.5">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter username"
                className="w-full bg-surface border border-border rounded-md px-3 py-2 text-sm text-text-primary placeholder:text-text-tertiary outline-none transition-colors focus:border-accent"
                required
              />
            </div>

            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter password"
                className="w-full bg-surface border border-border rounded-md px-3 py-2 text-sm text-text-primary placeholder:text-text-tertiary outline-none transition-colors focus:border-accent"
                required
              />
            </div>

            <Button type="submit" size="lg" disabled={loading} className="w-full mt-2 font-medium">
              {loading ? 'Authenticating...' : 'Sign In'}
            </Button>
          </form>
        </div>

        <div className="text-center text-xs text-text-tertiary pt-6 space-y-1">
          <p>Paradent Enterprises &copy; {new Date().getFullYear()}</p>
          <p>
            Software by{' '}
            <a
              href="https://kallistiq.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline transition-colors"
            >
              Kallistiq
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
