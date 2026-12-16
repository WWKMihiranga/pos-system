'use client';

import {
  DealerAccountModal,
  type WholesaleDealerRecord,
} from '@/components/customers/DealerAccountModal';

interface AddCustomerModalProps {
  onClose: () => void;
  onCustomerCreated: (customer: WholesaleDealerRecord) => void;
}

export function AddCustomerModal({ onClose, onCustomerCreated }: AddCustomerModalProps) {
  return (
    <DealerAccountModal onClose={onClose} onCustomerCreated={onCustomerCreated} />
  );
}
