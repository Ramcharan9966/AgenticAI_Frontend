import type { Agent } from "../../types/agent";

export const SummarizerAgent: Agent = {
  id: "summ",
  name: "Summarizer Agent",
  description: "Generates clinical summaries for doctors and staff.",
  status: "idle",
  successRate: 92,
  lastRun: "2025-02-10 09:10",
};
