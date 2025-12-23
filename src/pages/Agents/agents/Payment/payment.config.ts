import type { Agent } from "../../types/agent";

export const PaymentAgent: Agent = {
  id: "payment",
  name: "Payment Agent",
  description: "Tracks and reconciles ERA/EFT payment data.",
  status: "idle",
  successRate: 88,
  lastRun: "2025-02-08 14:30",
};
