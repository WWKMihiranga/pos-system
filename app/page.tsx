import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { getDefaultRouteForRole } from '@/lib/route-access';
import { maybeRunScheduledBackupForAdmin } from '@/lib/backup';

export default async function HomePage() {
  const session = await getServerSession(authOptions);

  if (session?.user?.role) {
    await maybeRunScheduledBackupForAdmin(session.user.role);
    redirect(getDefaultRouteForRole(session.user.role));
  }

  redirect('/login');
}
