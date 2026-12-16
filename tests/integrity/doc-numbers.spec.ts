import { test, expect } from '@playwright/test';
import { availableInvoiceNumber, documentYear, nextSequenceNumber, yearPrefix } from '@/lib/doc-numbers';

test('next number is highest + 1, ignoring gaps and other years', () => {
  expect(nextSequenceNumber('PO-2026-', [], 4)).toBe('PO-2026-0001');
  expect(nextSequenceNumber('PO-2026-', ['PO-2026-0002', 'PO-2026-0005', 'PO-2025-0099'], 4)).toBe('PO-2026-0006');
  expect(nextSequenceNumber('PL-2026-', ['PL-2026-009', 'PL-2026-010'], 3)).toBe('PL-2026-011');
  expect(nextSequenceNumber('RET-2026-', ['RET-2026-9999'], 4)).toBe('RET-2026-10000');
  expect(nextSequenceNumber('RET-2026-', ['RET-2026-0003-X'], 4)).toBe('RET-2026-0001');
});

test('year is Sri Lanka time', () => {
  // 31 Dec 2026 20:00 UTC is already 1 Jan 2027 01:30 in Colombo.
  expect(documentYear(new Date('2026-12-31T20:00:00Z'))).toBe(2027);
  expect(documentYear(new Date('2026-12-31T18:00:00Z'))).toBe(2026);
  expect(yearPrefix('TRF', new Date('2026-06-01T00:00:00Z'))).toBe('TRF-2026-');
});

test('invoice: proposed number, else -2, -3 …', () => {
  expect(availableInvoiceNumber('INV-RET-123456', [])).toBe('INV-RET-123456');
  expect(availableInvoiceNumber('INV-RET-123456', ['INV-RET-123456'])).toBe('INV-RET-123456-2');
  expect(availableInvoiceNumber('INV-RET-123456', ['INV-RET-123456', 'INV-RET-123456-2'])).toBe('INV-RET-123456-3');
});
