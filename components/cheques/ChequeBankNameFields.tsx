'use client';

import React from 'react';
import { Input, Select } from '@/components/ui/Input';
import {
  CHEQUE_BANK_OPTIONS,
  CHEQUE_BANK_OTHER,
} from '@/lib/cheque-banks';

interface ChequeBankNameFieldsProps {
  bankSelect: string;
  customBankName: string;
  branchName: string;
  onBankSelectChange: (value: string) => void;
  onCustomBankNameChange: (value: string) => void;
  onBranchNameChange: (value: string) => void;
}

export function ChequeBankNameFields({
  bankSelect,
  customBankName,
  branchName,
  onBankSelectChange,
  onCustomBankNameChange,
  onBranchNameChange,
}: ChequeBankNameFieldsProps) {
  return (
    <>
      <div>
        <label className="text-2xs text-text-secondary block mb-1">Bank name *</label>
        <Select aria-label="Bank name" value={bankSelect} onChange={(e) => onBankSelectChange(e.target.value)} required>
          <option value="">Select bank</option>
          {CHEQUE_BANK_OPTIONS.map((bank) => (
            <option key={bank} value={bank}>
              {bank}
            </option>
          ))}
          <option value={CHEQUE_BANK_OTHER}>Other (type below)</option>
        </Select>
      </div>
      {bankSelect === CHEQUE_BANK_OTHER && (
        <div>
          <label className="text-2xs text-text-secondary block mb-1">Bank name *</label>
          <Input aria-label="Bank name"
            value={customBankName}
            onChange={(e) => onCustomBankNameChange(e.target.value)}
            required
            placeholder="Enter bank name"
          />
        </div>
      )}
      <div>
        <label className="text-2xs text-text-secondary block mb-1">Branch (optional)</label>
        <Input aria-label="Branch (optional)"
          value={branchName}
          onChange={(e) => onBranchNameChange(e.target.value)}
          placeholder="Branch name"
        />
      </div>
    </>
  );
}
