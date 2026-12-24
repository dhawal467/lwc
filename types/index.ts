export type UserRole = 'admin' | 'manager';

export interface User {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  created_at: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  notes: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string | null;
  owner_id: string | null;
  track: string | null; // null for Phase 2 orders (track lives on each order_item)
  status: string;
  current_stage_key: string | null;
  priority: boolean;
  delivery_date: string | null;
  description: string | null;
  materials_checklist: string | null;
  quoted_amount: number | null;
  deleted_at: string | null;
  created_at: string;
  created_by: string | null;
  // Optional joined relations
  customers?: Pick<Customer, 'id' | 'name' | 'phone'> | null;
  owner?: Pick<User, 'id' | 'full_name'> | null;
  design_files?: DesignFile[];
  order_stages?: OrderStage[];
  order_items?: OrderItem[];
  payment_ledger?: PaymentLedgerEntry[];
}

export interface OrderStage {
  id: string;
  order_id: string;
  order_item_id: string | null; // null for Phase 1 stages; set for Phase 2 item stages
  stage_key: string;
  sequence_position: number;
  status: string;
  sanding_complete: boolean;
  started_at: string | null;
  completed_at: string | null;
  completed_by: string | null;
  notes: string | null;
  photo_url: string | null;
  qc_checks?: QcCheck[];
}

export interface OrderItem {
  id: string;
  order_id: string;
  name: string;
  description: string | null;
  quantity: number;
  track: string;
  unit_price: number | null;
  status: string;
  current_stage_key: string | null;
  photo_url: string | null;
  blocked?: boolean | null;
  blocked_reason?: string | null;
  blocked_note?: string | null;
  blocked_at?: string | null;
  deleted_at: string | null;
  created_at: string;
  order_stages?: OrderStage[];
}

export interface PaymentLedgerEntry {
  id: string;
  order_id: string;
  amount: number;
  payment_type: 'advance' | 'partial' | 'final';
  payment_date: string;
  notes: string | null;
  recorded_by: string | null;
  treasury_tx_group_id?: string | null;
  created_at: string;
}

export interface QcCheck {
  id: string;
  order_stage_id: string;
  checked_by: string | null;
  passed: boolean;
  checklist_json: Record<string, boolean | null> | null;
  failure_notes: string | null;
  photo_url?: string | null;
  checked_at: string;
}

export interface DesignFile {
  id: string;
  order_id: string;
  file_url: string;
  file_name: string | null;
  uploaded_by: string | null;
  uploaded_at: string;
}

export interface Worker {
  id: string;
  name: string;
  department: string | null;
  phone: string | null;
  active: boolean;
  created_at: string;
}

export interface WorkerAdvanceRecord {
  id: string;
  worker_id: string;
  date: string;
  amount: number;
  notes: string | null;
  recorded_by: string | null;
  treasury_tx_group_id: string | null;
  created_at: string;
}

export interface PayrollSettlementRecord {
  id: string;
  worker_id: string;
  month: string;
  shifts_count: number;
  daily_rate: number;
  gross_wage: number;
  advances_deducted: number;
  net_paid: number;
  carryover_balance: number;
  settled_by: string | null;
  settled_at: string;
  notes: string | null;
  treasury_tx_group_id: string | null;
}

export interface AuditLog {
  id: string;
  table_name: string;
  record_id: string;
  action: 'INSERT' | 'UPDATE' | 'DELETE';
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  changed_by: string | null;
  /** Joined from public.users.full_name */
  changed_by_name: string;
  created_at: string;
}
