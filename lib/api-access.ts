import { UserRole } from '@/types';
import { hasPermission, ROLE_PERMISSIONS } from '@/lib/permissions';

/**
 * Who may call which API route, by HTTP method. Enforced in middleware for every /api request.
 * Plan and reasoning: docs/security/ROLE-CHECKS.md §4.
 *
 * Fail closed: a path or method that is not listed here is allowed for SUPER_ADMIN only.
 * When you add an API route, add it here with the same permission as the screen that calls it.
 * Checks that depend on the request body or record (cash tray, sale channel) live in the
 * handlers, using lib/api-auth.ts.
 */

type Permission = keyof (typeof ROLE_PERMISSIONS)['SUPER_ADMIN'];
/** Any one of the listed permissions is enough. `'ANY'` = any signed-in role. */
type Requirement = 'ANY' | Permission[];
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface ApiRule {
  /** Path pattern; `*` matches one segment, `**` matches the rest of the path. */
  path: string;
  read?: Requirement;
  write?: Requirement;
  /** Per-method override of read/write. */
  methods?: Partial<Record<Method, Requirement>>;
}

const INVENTORY: Permission[] = ['canManageInventory'];
const CHEQUES_SCREEN: Permission[] = ['canManagePurchaseOrders', 'canManageCreditLimits'];
const ANY_TILL: Permission[] = ['canAccessRetailPos', 'canAccessWholesalePos'];

/** Most specific first: the first matching rule wins. */
export const API_RULES: ApiRule[] = [
  { path: '/api/analytics', read: ['canViewReports'] },

  { path: '/api/bank-accounts', read: CHEQUES_SCREEN, write: CHEQUES_SCREEN },

  { path: '/api/brands/**', read: INVENTORY, write: INVENTORY },
  { path: '/api/brands', read: INVENTORY, write: INVENTORY },
  { path: '/api/categories/**', read: INVENTORY, write: INVENTORY },
  { path: '/api/categories', read: INVENTORY, write: INVENTORY },

  // Write rules (tray / transfer) are applied in the handler.
  { path: '/api/cash-drawer', read: 'ANY', write: 'ANY' },

  { path: '/api/cheques/**', read: [...CHEQUES_SCREEN, 'canManageSuppliers'], write: CHEQUES_SCREEN },
  { path: '/api/cheques', read: [...CHEQUES_SCREEN, 'canManageSuppliers'], write: CHEQUES_SCREEN },

  // DELETE /api/customers/[id] is additionally SUPER_ADMIN-only in its handler.
  { path: '/api/customers/**', read: ['canManageCustomers'], write: ['canManageCustomers'] },
  { path: '/api/customers', read: ['canManageCustomers'], write: ['canManageCustomers'] },

  { path: '/api/inventory/adjustments', read: ['canAdjustStock'], write: ['canAdjustStock'] },
  { path: '/api/inventory/low-stock-count', read: 'ANY' },
  { path: '/api/inventory/receive', write: INVENTORY },
  { path: '/api/inventory/transfer', read: INVENTORY, write: INVENTORY },

  { path: '/api/material-recipes/**', read: INVENTORY, write: INVENTORY },
  { path: '/api/material-recipes', read: INVENTORY, write: INVENTORY },
  { path: '/api/material-types/**', read: [...INVENTORY, 'canManagePurchaseOrders'], write: INVENTORY },
  { path: '/api/material-types', read: [...INVENTORY, 'canManagePurchaseOrders'], write: INVENTORY },
  { path: '/api/materials/**', read: INVENTORY, write: INVENTORY },
  { path: '/api/materials', read: INVENTORY, write: INVENTORY },
  { path: '/api/production-lines/**', read: INVENTORY, write: INVENTORY },
  { path: '/api/production-lines', read: INVENTORY, write: INVENTORY },
  { path: '/api/products/**', read: INVENTORY, write: INVENTORY },
  { path: '/api/products', read: INVENTORY, write: INVENTORY },

  { path: '/api/promo-codes/validate', write: ANY_TILL },
  { path: '/api/promo-codes/redeem', write: ANY_TILL },
  { path: '/api/promo-codes/**', read: ['canManageCreditLimits'], write: ['canManageCreditLimits'] },
  { path: '/api/promo-codes', read: ['canManageCreditLimits'], write: ['canManageCreditLimits'] },

  { path: '/api/purchase-ledger', read: ['canManagePurchaseOrders'] },
  { path: '/api/purchase-orders/**', read: ['canManagePurchaseOrders'], write: ['canManagePurchaseOrders'] },
  { path: '/api/purchase-orders', read: ['canManagePurchaseOrders'], write: ['canManagePurchaseOrders'] },

  // Channel (retail / wholesale) is checked in the handlers.
  { path: '/api/returns/lookup', read: ['canProcessReturns'] },
  { path: '/api/returns', read: ['canProcessReturns'], write: ['canProcessReturns'] },

  { path: '/api/sales/*/payments', write: ['canManageCustomers'] },
  { path: '/api/sales/*', read: ['canViewSalesHistory', 'canManageCustomers'] },
  { path: '/api/sales', read: ['canViewSalesHistory'], write: ANY_TILL },

  { path: '/api/settings/backup/**', read: ['canManageUsers'], write: ['canManageUsers'] },
  { path: '/api/settings/backup', read: ['canManageUsers'], write: ['canManageUsers'] },
  { path: '/api/settings/store', read: ['canManageCreditLimits'], write: ['canManageCreditLimits'] },

  { path: '/api/suppliers/**', read: ['canManageSuppliers'], write: ['canManageSuppliers'] },
  { path: '/api/suppliers', read: ['canManageSuppliers'], write: ['canManageSuppliers'] },

  { path: '/api/uploads/product-image', write: INVENTORY },
];

function toRegExp(pattern: string): RegExp {
  const body = pattern
    .split('/')
    .map((seg) => (seg === '**' ? '.+' : seg === '*' ? '[^/]+' : seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('/');
  return new RegExp(`^${body}/?$`);
}

const COMPILED = API_RULES.map((rule) => ({ rule, re: toRegExp(rule.path) }));

export function findApiRule(pathname: string): ApiRule | undefined {
  return COMPILED.find(({ re }) => re.test(pathname))?.rule;
}

function requirementFor(rule: ApiRule, method: string): Requirement | undefined {
  const m = method.toUpperCase();
  const override = rule.methods?.[m as Method];
  if (override) return override;
  if (m === 'GET' || m === 'HEAD') return rule.read;
  if (m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE') return rule.write;
  return undefined;
}

/**
 * Whether `role` may call `method pathname`. OPTIONS is always allowed (CORS preflight);
 * anything unlisted is SUPER_ADMIN-only.
 */
export function canCallApi(role: UserRole, method: string, pathname: string): boolean {
  if (method.toUpperCase() === 'OPTIONS') return true;
  if (role === 'SUPER_ADMIN') return true;
  const rule = findApiRule(pathname);
  const req = rule && requirementFor(rule, method);
  if (!req) return false;
  if (req === 'ANY') return true;
  return req.some((p) => hasPermission(role, p));
}

export const API_FORBIDDEN_MESSAGE = "You don't have permission to do this.";
