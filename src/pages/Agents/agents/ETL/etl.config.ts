import type { Agent } from "../../types/agent";

export const ETLAgent: Agent = {
  id: "etl",
  name: "ETL Agent",
  description: "Extracts, cleans, and validates uploaded EHR data.",
  status: "idle",
  successRate: 96,
  lastRun: "2025-02-10 09:40",
};
