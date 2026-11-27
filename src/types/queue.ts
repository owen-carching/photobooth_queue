export type QueueStatus = "waiting" | "serving" | "done" | "cancelled";

export interface QueueEntry {
  id: string;
  queue_number: number;
  queue_date: string; // YYYY-MM-DD
  registered_time?: string; // HH:MM:SS AM/PM (Malaysia Time)
  full_name: string;
  phone_number: string;
  status: QueueStatus;
  created_at: string;
  updated_at?: string;
}

/**
 * Public-safe ticket view returned to a specific guest on `/ticket`.
 */
export interface PublicTicketView {
  id: string;
  queue_number: number;
  queue_date: string;
  first_name: string;
  status: QueueStatus;
  created_at: string;
}

/**
 * Summary snapshot of today's queue for the iPad split display (`/`)
 * and the guest live queue view (`/ticket`).
 */
export interface QueueSummary {
  queueDate: string;
  currentlyServing: number | null;
  currentlyServingName: string | null;
  latestIssuedNumber: number;
  totalJoinedToday: number;
  waitingCount: number;
  doneCount: number;
  nextWaitingNumber: number | null;
  storageMode: "supabase" | "local-memory";
  pinRequired: boolean;
}

export interface TicketStateResponse {
  summary: QueueSummary;
  ticket: PublicTicketView | null;
  peopleAhead: number;
  isYourTurn: boolean;
}
