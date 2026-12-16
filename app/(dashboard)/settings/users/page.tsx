'use client';

import React, { useState } from 'react';
import { Plus, User } from 'lucide-react';
import { UserRole } from '@/types';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

export default function UsersPage() {
  const [users] = useState([
    {
      id: 'usr-1',
      name: 'Vikram Admin',
      email: 'admin@paradentpos.com',
      role: 'SUPER_ADMIN' as UserRole,
      phone: '+94 77 123 4567',
      status: 'Active',
    },
    {
      id: 'usr-2',
      name: 'Saman Perera',
      email: 'saman@paradentpos.com',
      role: 'MANAGER' as UserRole,
      phone: '+94 77 987 6543',
      status: 'Active',
    },
    {
      id: 'usr-3',
      name: 'Nimali Silva',
      email: 'nimali@paradentpos.com',
      role: 'CASHIER' as UserRole,
      phone: '+94 71 555 1234',
      status: 'Active',
    },
    {
      id: 'usr-4',
      name: 'Kavinda Jay',
      email: 'kavinda@paradentpos.com',
      role: 'WHOLESALE_STAFF' as UserRole,
      phone: '+94 76 444 8899',
      status: 'Active',
    },
  ]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="User management"
        subtitle="Manage system access permissions for cashiers, managers, and wholesale staff"
        actions={
          <Button size="sm">
            <Plus className="w-4 h-4" /> Add staff member
          </Button>
        }
      />

      {/* Users Table */}
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h2 className="font-semibold text-sm text-text-primary flex items-center gap-2">
            <User className="w-4 h-4 text-text-secondary" /> Authorized staff accounts
          </h2>
          <span className="text-xs text-text-secondary">{users.length} users</span>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table w-full text-sm text-left">
            <thead className="bg-canvas text-text-secondary text-xs border-b border-border">
              <tr>
                <th className="py-2.5 px-4 font-medium">Staff member</th>
                <th className="py-2.5 px-4 font-medium">Email</th>
                <th className="py-2.5 px-4 font-medium">Phone</th>
                <th className="py-2.5 px-4 font-medium text-center">Role</th>
                <th className="py-2.5 px-4 font-medium text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-surface-hover transition-colors">
                  <td data-label="Staff member" className="py-2.5 px-4 font-medium text-text-primary">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-surface-hover border border-border text-text-secondary flex items-center justify-center text-xs font-medium shrink-0">
                        {u.name.substring(0, 1)}
                      </div>
                      {u.name}
                    </div>
                  </td>
                  <td data-label="Email" className="py-2.5 px-4 text-text-secondary">{u.email}</td>
                  <td data-label="Phone" className="py-2.5 px-4 text-text-secondary md:whitespace-nowrap">{u.phone}</td>
                  <td data-label="Role" className="py-2.5 px-4 text-center">
                    <Badge
                      variant={
                        u.role === 'SUPER_ADMIN'
                          ? 'danger'
                          : u.role === 'MANAGER'
                          ? 'warning'
                          : u.role === 'WHOLESALE_STAFF'
                          ? 'neutral'
                          : 'success'
                      }
                    >
                      {u.role}
                    </Badge>
                  </td>
                  <td data-label="Status" className="py-2.5 px-4 text-center">
                    <Badge variant="success">{u.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
