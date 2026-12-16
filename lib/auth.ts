import bcrypt from 'bcryptjs';
import { UserSession } from '@/types';

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export const MOCK_SESSIONS: Record<string, UserSession> = {
  admin: {
    id: 'usr-admin',
    name: 'Vikram Admin',
    email: 'admin@paradentpos.com',
    role: 'SUPER_ADMIN',
    phone: '+94 77 123 4567',
  },
  manager: {
    id: 'usr-manager',
    name: 'Saman Perera (Manager)',
    email: 'saman@paradentpos.com',
    role: 'MANAGER',
    phone: '+94 77 987 6543',
  },
  cashier: {
    id: 'usr-cashier',
    name: 'Nimali Silva (Retail Cashier)',
    email: 'nimali@paradentpos.com',
    role: 'CASHIER',
    phone: '+94 71 555 1234',
  },
  wholesale: {
    id: 'usr-wholesale',
    name: 'Kavinda Jay (Wholesale Exec)',
    email: 'kavinda@paradentpos.com',
    role: 'WHOLESALE_STAFF',
    phone: '+94 76 444 8899',
  },
};
