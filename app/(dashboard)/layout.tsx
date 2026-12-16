import { getServerSession } from 'next-auth';
import { AuthProvider } from '@/components/providers/AuthProvider';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { authOptions } from '@/lib/auth-options';

/**
 * Reads the login on the server and hands it to the page, so the app opens straight
 * away instead of showing "Loading Paradent POS..." while the browser asks for it.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  return (
    <AuthProvider session={session}>
      <DashboardShell>{children}</DashboardShell>
    </AuthProvider>
  );
}
