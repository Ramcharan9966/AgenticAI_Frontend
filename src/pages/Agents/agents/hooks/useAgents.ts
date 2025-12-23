// import { useCallback, useState, useRef } from "react";
// import type { Agent } from "../types/agent";
// import { runAgentApi } from "../api/agentApi";

// export function useAgents(initial: Agent[]) {
//   const [agents, setAgents] = useState<Agent[]>(initial);
//   const [logs, setLogs] = useState<string[]>([]);
//   const busyRef = useRef<Record<string, boolean>>({});

//   const pushLog = useCallback((msg: string) => {
//     setLogs((s) => [msg, ...s]);
//   }, []);

//   const runAgent = useCallback(async (id: string) => {
//     if (busyRef.current[id]) return;
//     busyRef.current[id] = true;

//     setAgents((prev) => prev.map(a => a.id === id ? { ...a, status: "running" } : a));
//     pushLog(`🚀 ${id} started`);

//     const controller = new AbortController();
//     try {
//       const data = await runAgentApi(id, controller.signal);

//       setAgents((prev) =>
//         prev.map((a) =>
//           a.id === id
//             ? { ...a, status: "completed", lastRun: new Date().toLocaleString(), successRate: typeof data.successRate === "number" ? data.successRate : a.successRate }
//             : a
//         )
//       );

//       pushLog(`✅ ${id} completed — ${JSON.stringify(data)}`);
//       return data;
//     } catch (err: any) {
//       pushLog(`❌ ${id} FAILED — ${err?.response?.data || err?.message || "unknown"}`);
//       setAgents((prev) => prev.map(a => a.id === id ? { ...a, status: "idle" } : a));
//       throw err;
//     } finally {
//       delete busyRef.current[id];
//     }
//   }, [pushLog]);

//   const runAllSequential = useCallback(async () => {
//     pushLog("🧠 Super Agent started");
//     for (const a of agents) {
//       try {
//         await runAgent(a.id);
//       } catch {
//         pushLog(`🛑 Super pipeline stopped — ${a.id} failed`);
//         return;
//       }
//     }
//     pushLog("🎉 Super Agent pipeline completed");
//   }, [agents, runAgent, pushLog]);

//   return { agents, setAgents, logs, runAgent, runAllSequential };
// }


// src/hooks/useAgents.ts
import { useEffect, useRef, useState } from 'react';
import { initiateClaim, getPresignUpload, notifyUploadComplete, getStatus } from '../apiAgent/agentApis';

type JobState = {
  jobId?: string;
  status?: string;
  progress?: number;
  resultKey?: string;
  logs?: string[]; // optional agent logs
};

const WS_URL = process.env.REACT_APP_WS_URL || ''; // wss://...

export default function useAgents() {
  const [job, setJob] = useState<JobState>({});
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<number>(0);

  // connect WebSocket and listen for job updates
  useEffect(() => {
    if (!WS_URL) return;
    const token = localStorage.getItem('idToken');
    // attach token as query param; validate in connect lambda on backend
    const url = token ? `${WS_URL}?token=${encodeURIComponent(token)}` : WS_URL;

    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      // console.log('ws open');
      reconnectRef.current = 0;
    };

    ws.onmessage = (ev) => {
      try {
        const payload = JSON.parse(ev.data) as any;
        // expect messages: { jobId, status, progress, logs, resultKey }
        setJob((prev) => {
          if (!prev.jobId || prev.jobId !== payload.jobId) return prev;
          return {
            ...prev,
            status: payload.status ?? prev.status,
            progress: payload.progress ?? prev.progress,
            resultKey: payload.resultKey ?? prev.resultKey,
            logs: payload.logs ? (prev.logs ?? []).concat(payload.logs) : prev.logs,
          };
        });
      } catch (err) {
        console.warn('Malformed WS message', ev.data);
      }
    };

    ws.onclose = () => {
      // reconnect with exponential backoff
      reconnectRef.current = Math.min(30000, reconnectRef.current + 1000);
      setTimeout(() => {
        // recreate connection by updating state (effect re-run) - here simply re-call useEffect by no-op
        // naive reconnect:
        if (wsRef.current === ws) wsRef.current = null;
        // we won't create a new WS inside cleanup; rely on effect re-run by doing nothing, keep simple
      }, reconnectRef.current);
    };

    ws.onerror = (err) => {
      console.error('ws error', err);
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, []);

  // function to start job (initiate + optional file upload)
  async function startJob(payload: any, file?: File) {
    const { jobId } = await initiateClaim(payload);
    setJob({ jobId, status: 'QUEUED' });

    if (file) {
      const key = `extracted/${jobId}/${file.name}`;
      const presign = await getPresignUpload(key);
      // upload using fetch PUT
      const putR = await fetch(presign.url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
      if (!putR.ok) throw new Error('Upload failed');
      // optionally notify backend that upload is complete
      await notifyUploadComplete(jobId, key);
    }

    // optional immediate poll for quick status
    pollStatus(jobId);
  }

  // poll status for a jobId (fallback if WS not providing updates)
  async function pollStatus(jobId: string) {
    try {
      const s = await getStatus(jobId);
      setJob((prev) => ({ ...(prev ?? {}), jobId: s.jobId, status: s.status, progress: s.progress, resultKey: s.resultKey }));
      if (s.status !== 'COMPLETE' && s.status !== 'FAILED') {
        setTimeout(() => pollStatus(jobId), 3000);
      }
    } catch (err) {
      console.error('poll status err', err);
      setTimeout(() => pollStatus(jobId), 5000);
    }
  }

  async function fetchResultPresign() {
    if (!job.jobId) throw new Error('no jobId');
    const r = await getStatus(job.jobId); // ensure up-to-date
    if (r.resultKey) {
      const presign = await getStatus(job.jobId); // if backend returns presign on status; else call getResultPresign
      return presign;
    }
    // fallback call
    // import getResultPresign if you want to call that directly
    return null;
  }

  return {
    job,
    startJob,
    pollStatus,
    fetchResultPresign,
  };
}
