import type { Agent } from "../../types/agent";

export const ClaimAgent: Agent = {
  id: "claim",
  name: "Claim Agent",
  description: "Auto-generates and validates insurance claims.",
  status: "idle",
  successRate: 89,
  lastRun: "2025-02-09 17:25",
};
