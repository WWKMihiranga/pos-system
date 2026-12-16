import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { UserRole } from '@/types';
import { getAuthSecret } from '@/lib/auth-secret';

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        username: { label: 'Username', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) {
          return null;
        }

        const username = credentials.username.trim();
        const password = credentials.password;

        const retailUser = process.env.RETAIL_USERNAME || 'retail';
        const retailPass = process.env.RETAIL_PASSWORD || 'Retail@123';

        const wholesaleUser = process.env.WHOLESALE_USERNAME || 'wholesale';
        const wholesalePass = process.env.WHOLESALE_PASSWORD || 'Wholesale@123';

        const adminUser = process.env.ADMIN_USERNAME || 'admin';
        const adminPass = process.env.ADMIN_PASSWORD || 'Admin@123';

        if (username === retailUser && password === retailPass) {
          return {
            id: 'usr-retail',
            name: 'Retail Cashier',
            username: retailUser,
            role: 'CASHIER' as UserRole,
          };
        }

        if (username === wholesaleUser && password === wholesalePass) {
          return {
            id: 'usr-wholesale',
            name: 'Wholesale Executive',
            username: wholesaleUser,
            role: 'WHOLESALE_STAFF' as UserRole,
          };
        }

        if (username === adminUser && password === adminPass) {
          return {
            id: 'usr-admin',
            name: 'System Admin',
            username: adminUser,
            role: 'SUPER_ADMIN' as UserRole,
          };
        }

        return null;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.username = user.username;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.username = token.username;
        session.user.role = token.role;
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
  },
  secret: getAuthSecret(),
};
