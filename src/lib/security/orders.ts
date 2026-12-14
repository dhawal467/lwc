import { isUuid } from "@/lib/treasury/validators";

export interface SanitizedCreateOrderPayload {
  customer_id: string;
  delivery_date?: string | null;
  description?: string | null;
  materials_checklist?: unknown;
  quoted_amount?: number | null;
  track?: string;
  priority: boolean;
  status: "confirmed";
}

export type OrderValidationResult =
  | { ok: true; value: SanitizedCreateOrderPayload }
  | { ok: false; error: string };

/**
 * Strips privileged/internal DB columns from order creation requests so callers
 * cannot bypass the order FSM or admin-only priority flag via mass assignment.
 */
export function pickCreateOrderFields(
  raw: Record<string, unknown>,
  isAdmin: boolean
): OrderValidationResult {
  if (!isUuid(raw.customer_id)) {
    return { ok: false, error: "Valid customer_id is required" };
  }

  let quotedAmount: number | null | undefined = undefined;
  if (raw.quoted_amount !== undefined && raw.quoted_amount !== null && raw.quoted_amount !== "") {
    const parsed = Number(raw.quoted_amount);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return { ok: false, error: "quoted_amount must be a non-negative number" };
    }
    quotedAmount = parsed;
  } else if (raw.quoted_amount === null) {
    quotedAmount = null;
  }

  const sanitized: SanitizedCreateOrderPayload = {
    customer_id: raw.customer_id,
    status: "confirmed",
    priority: isAdmin && typeof raw.priority === "boolean" ? raw.priority : false,
  };

  if (typeof raw.delivery_date === "string" || raw.delivery_date === null) {
    sanitized.delivery_date = raw.delivery_date;
  }
  if (typeof raw.description === "string" || raw.description === null) {
    sanitized.description = raw.description;
  }
  if (raw.materials_checklist !== undefined) {
    sanitized.materials_checklist = raw.materials_checklist;
  }
  if (quotedAmount !== undefined) {
    sanitized.quoted_amount = quotedAmount;
  }
  if (typeof raw.track === "string" && (raw.track === "A" || raw.track === "B")) {
    sanitized.track = raw.track;
  }

  return { ok: true, value: sanitized };
}
