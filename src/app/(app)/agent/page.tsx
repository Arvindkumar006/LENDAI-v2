"use client";

import React, { useState, useEffect, useRef } from "react";
import { useAgent } from "@/context/AgentContext";
import GlassCard from "@/components/ui/GlassCard";
import Button from "@/components/ui/Button";

// Interfaces mirrored from types
interface PlanStep {
  id: string;
  label: string;
  sub: string;
  status: "pending" | "running" | "completed" | "failed";
  tool?: string;
  retryCount: number;
  error?: string;
}

interface ToolCall {
  tool: string;
  args: Record<string, any>;
  result?: any;
  status: "running" | "success" | "failed";
  timestamp: number;
}

interface MemoryState {
  payments: any[];
  merchantTrust: Record<string, number>;
  budgetLimit: number;
  budgetSpent: number;
  providerReliability: Record<string, { successes: number; failures: number }>;
  preferredProviders: Record<string, string>;
}

export default function AgentPage() {
  const { state: agentContextState } = useAgent();
  const [prompt, setPrompt] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  
  // Real-time states streamed via SSE
  const [planSteps, setPlanSteps] = useState<PlanStep[]>([]);
  const [reasoningLogs, setReasoningLogs] = useState<{ id: string; time: number; text: string }[]>([]);
  const [toolCalls, setToolCalls] = useState<ToolCall[]>([]);
  const [decisions, setDecisions] = useState<{ id: string; tool: string; approved: boolean; reason: string }[]>([]);
  const [agentSummary, setAgentSummary] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // Memory snapshot
  const [memory, setMemory] = useState<MemoryState>({
    payments: [],
    merchantTrust: {},
    budgetLimit: 50000000,
    budgetSpent: 0,
    providerReliability: {
      "gitlab-mcp": { successes: 5, failures: 0 },
      "merchant-vault-A": { successes: 4, failures: 2 },
      "merchant-vault-B": { successes: 8, failures: 0 }
    },
    preferredProviders: {
      "dependency-scan": "merchant-vault-B"
    }
  });

  const eventSourceRef = useRef<EventSource | null>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll timeline logs
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [reasoningLogs]);

  // Cleanup EventSource on unmount
  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, []);

  const resetAgent = async () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }
    setIsRunning(false);
    setPlanSteps([]);
    setReasoningLogs([]);
    setToolCalls([]);
    setDecisions([]);
    setAgentSummary(null);
    setErrorMsg(null);

    // Call API route to reset the server-side agent memory
    try {
      await fetch("/api/agent/run?reset=true");
      // Load default memory state locally
      setMemory({
        payments: [],
        merchantTrust: {},
        budgetLimit: 50000000,
        budgetSpent: 0,
        providerReliability: {
          "gitlab-mcp": { successes: 5, failures: 0 },
          "merchant-vault-A": { successes: 4, failures: 2 },
          "merchant-vault-B": { successes: 8, failures: 0 }
        },
        preferredProviders: {
          "dependency-scan": "merchant-vault-B"
        }
      });
    } catch (err) {
      console.error("Failed to reset memory", err);
    }
  };

  const startCoordinator = () => {
    if (isRunning) return;

    // Reset previous states but keep current memory loaded
    setPlanSteps([]);
    setReasoningLogs([]);
    setToolCalls([]);
    setDecisions([]);
    setAgentSummary(null);
    setErrorMsg(null);
    setIsRunning(true);

    const promptToUse = prompt.trim() || "Deploy my production service";
    const sseUrl = `/api/agent/run?prompt=${encodeURIComponent(promptToUse)}`;
    const eventSource = new EventSource(sseUrl);
    eventSourceRef.current = eventSource;

    eventSource.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const { type, timestamp, data } = payload;

        switch (type) {
          case "AGENT_THINKING":
            setReasoningLogs((prev) => [
              ...prev,
              { id: `${timestamp}-${Math.random()}`, time: timestamp, text: data.message }
            ]);
            break;

          case "PLAN_CREATED":
            setPlanSteps(data.plan.steps);
            break;

          case "STEP_STARTED":
            setPlanSteps((prev) =>
              prev.map((step) =>
                step.id === data.stepId ? { ...step, status: "running" } : step
              )
            );
            break;

          case "STEP_COMPLETED":
            setPlanSteps((prev) =>
              prev.map((step) =>
                step.id === data.stepId ? { ...step, status: "completed" } : step
              )
            );
            break;

          case "STEP_FAILED":
            setPlanSteps((prev) =>
              prev.map((step) =>
                step.id === data.stepId ? { ...step, status: "failed", error: data.error } : step
              )
            );
            break;

          case "DECISION_MADE":
            setDecisions((prev) => [
              ...prev,
              {
                id: `${timestamp}-${Math.random()}`,
                tool: data.tool,
                approved: data.approved,
                reason: data.reason
              }
            ]);
            break;

          case "TOOL_CALLING":
            setToolCalls((prev) => [
              ...prev,
              {
                tool: data.tool,
                args: data.args,
                status: "running",
                timestamp
              }
            ]);
            break;

          case "TOOL_COMPLETED":
            setToolCalls((prev) =>
              prev.map((tc) =>
                tc.tool === data.tool && tc.status === "running"
                  ? { ...tc, status: "success", result: data.result }
                  : tc
              )
            );
            break;

          case "TOOL_FAILED":
            setToolCalls((prev) =>
              prev.map((tc) =>
                tc.tool === data.tool && tc.status === "running"
                  ? { ...tc, status: "failed", result: data.error }
                  : tc
              )
            );
            break;

          case "MEMORY_UPDATED":
            if (data.memory) {
              setMemory(data.memory);
            }
            break;

          case "AGENT_FINISHED":
            setAgentSummary(data.summary);
            setIsRunning(false);
            eventSource.close();
            break;

          case "AGENT_ERROR":
            setErrorMsg(data.error);
            setIsRunning(false);
            eventSource.close();
            break;

          default:
            break;
        }
      } catch (err) {
        console.error("Error processing stream message", err);
      }
    };

    eventSource.onerror = (err) => {
      console.error("SSE connection error", err);
      setErrorMsg("Connection to the agent coordinator stream was interrupted.");
      setIsRunning(false);
      eventSource.close();
    };
  };

  const getStepBadgeColor = (status: PlanStep["status"]) => {
    switch (status) {
      case "running":
        return "bg-amber-500/20 text-amber-400 border border-amber-500/40 animate-pulse";
      case "completed":
        return "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40";
      case "failed":
        return "bg-red-500/20 text-red-400 border border-red-500/40";
      default:
        return "bg-slate-800/40 text-slate-400 border border-slate-700/50";
    }
  };

  const formatBtc = (sats: number) => (sats / 1e8).toFixed(8);
  const formatUsdcx = (micro: number) => (micro / 1e6).toFixed(2);

  return (
    <div
      className="min-h-screen font-mono text-slate-100 bg-[#02050b]"
      style={{
        backgroundImage: `
          radial-gradient(ellipse at 20% 0%, rgba(14,165,233,0.08) 0%, transparent 60%),
          radial-gradient(ellipse at 80% 100%, rgba(167,139,250,0.06) 0%, transparent 60%)
        `,
      }}
    >
      {/* Top Banner Status Info */}
      <div className="border-b border-slate-800/60 bg-[#050810]/60 backdrop-blur-sm">
        <div className="max-w-screen-xl mx-auto px-4 py-3 flex flex-wrap justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <h1 className="text-[13px] font-black tracking-wider uppercase text-slate-300">
              Lend402 AI Coordinator Dashboard
            </h1>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-500">sBTC FLOAT:</span>
              <span className="text-[11px] font-bold text-amber-400">
                {formatBtc(Number(agentContextState.treasury.sbtcBalance))} sBTC
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-500">SPENT BUDGET:</span>
              <span className="text-[11px] font-bold text-cyan-400">
                ${formatUsdcx(memory.budgetSpent)} / ${formatUsdcx(memory.budgetLimit)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <main className="max-w-screen-xl mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-[11fr_9fr] gap-6">
        
        {/* Left Column: Input + Reasoning Timeline + Plan Graph */}
        <div className="flex flex-col gap-6 min-w-0">
          
          {/* AI Console Input */}
          <GlassCard>
            <div className="p-4 flex flex-col gap-3">
              <div className="flex justify-between items-center">
                <span className="text-[10px] tracking-wider text-slate-500 uppercase font-black">
                  AI COORDINATOR ORCHESTRATOR
                </span>
                <span className="text-[9px] text-slate-600 bg-slate-900/60 px-2 py-0.5 rounded border border-slate-800">
                  powered by Gemini
                </span>
              </div>
              
              <div className="flex gap-2">
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  disabled={isRunning}
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 transition-colors"
                  placeholder="Ask the agent to perform a workflow..."
                />
                {isRunning ? (
                  <Button variant="danger" size="md" onClick={resetAgent}>
                    Cancel Run
                  </Button>
                ) : (
                  <Button variant="primary" size="md" onClick={startCoordinator}>
                    Run Agent
                  </Button>
                )}
              </div>
            </div>
          </GlassCard>

          {/* Execution Plan Graph */}
          {planSteps.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-[10px] tracking-wider text-slate-500 uppercase font-black px-1">
                Plan Execution Graph
              </span>
              <GlassCard>
                <div className="p-5 flex flex-col gap-4">
                  {planSteps.map((step, idx) => (
                    <div key={step.id} className="relative flex gap-4">
                      {/* Connector Line */}
                      {idx < planSteps.length - 1 && (
                        <div
                          className="absolute left-4 top-8 w-0.5 h-10 bg-slate-800 transition-colors duration-300"
                          style={{
                            backgroundColor:
                              step.status === "completed" ? "#34d399" : "#1e293b",
                          }}
                        />
                      )}

                      {/* Node Circle */}
                      <div
                        className={`w-8.5 h-8.5 rounded-full flex items-center justify-center font-bold text-xs select-none transition-all duration-500 border-2 shrink-0 ${
                          step.status === "completed"
                            ? "bg-emerald-950/20 border-emerald-400 text-emerald-400"
                            : step.status === "running"
                            ? "bg-amber-950/20 border-amber-400 text-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.25)] animate-pulse"
                            : step.status === "failed"
                            ? "bg-red-950/20 border-red-400 text-red-400"
                            : "bg-slate-950 border-slate-800 text-slate-600"
                        }`}
                      >
                        {step.status === "completed" ? "✓" : idx + 1}
                      </div>

                      {/* Content details */}
                      <div className="flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-900/60 pb-3">
                        <div className="min-w-0">
                          <p className={`text-xs font-bold ${step.status === "running" ? "text-amber-300" : "text-slate-300"}`}>
                            {step.label}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5 leading-relaxed">{step.sub}</p>
                          {step.error && (
                            <p className="text-[9px] text-red-400 mt-1 bg-red-950/30 px-2 py-1 rounded border border-red-900/50">
                              Error: {step.error}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-center">
                          {step.tool && (
                            <span className="text-[8px] bg-cyan-950/20 border border-cyan-800/40 text-cyan-400 px-2 py-0.5 rounded uppercase tracking-wider">
                              Tool: {step.tool}
                            </span>
                          )}
                          <span className={`text-[9px] px-2 py-0.5 rounded font-black tracking-widest uppercase ${getStepBadgeColor(step.status)}`}>
                            {step.status}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </GlassCard>
            </div>
          )}

          {/* Reasoning Timeline */}
          <div className="flex-1 flex flex-col gap-2 min-h-[300px]">
            <span className="text-[10px] tracking-wider text-slate-500 uppercase font-black px-1">
              Gemini Reasoning Timeline
            </span>
            <div
              className="flex-1 rounded-xl p-4 overflow-y-auto max-h-[420px] bg-slate-950/80 border border-slate-800/80 flex flex-col gap-2.5"
              style={{ scrollbarWidth: "thin", scrollbarColor: "#1e293b transparent" }}
            >
              {reasoningLogs.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-slate-600 gap-1.5 py-16">
                  <span className="text-[16px] opacity-40">🤖</span>
                  <span className="text-[9px] uppercase tracking-wider select-none">
                    Waiting for agent execution
                  </span>
                </div>
              ) : (
                reasoningLogs.map((log) => (
                  <div key={log.id} className="flex gap-3 text-xs leading-relaxed py-1 px-1 rounded hover:bg-slate-900/30">
                    <span className="text-[10px] text-slate-600 select-none font-bold tabular-nums">
                      [{new Date(log.time).toLocaleTimeString()}]
                    </span>
                    <span className="text-slate-400">{log.text}</span>
                  </div>
                ))
              )}
              <div ref={logsEndRef} />
            </div>
          </div>
        </div>

        {/* Right Column: Decisions + Tool calls + Memory */}
        <div className="flex flex-col gap-6 min-w-0">
          
          {/* Collateral Lock & Active Debt Gauge */}
          <GlassCard>
            <div className="p-4 flex flex-col gap-4">
              <span className="text-[10px] tracking-wider text-slate-500 uppercase font-black">
                Collateral & Debt Monitor
              </span>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-900 flex flex-col">
                  <span className="text-[9px] text-slate-500 tracking-wider">sBTC COLLATERAL LOCKED</span>
                  <span className="text-lg font-black text-amber-500 mt-1">
                    {memory.payments.length > 0
                      ? formatBtc(memory.payments.reduce((acc, p) => acc + (p.collateralSbtc || 0), 0))
                      : "0.00000000"}
                  </span>
                  <span className="text-[9px] text-slate-600 mt-1">in stacks vault contracts</span>
                </div>

                <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-900 flex flex-col">
                  <span className="text-[9px] text-slate-500 tracking-wider">ACTIVE JIT USDCx DEBT</span>
                  <span className="text-lg font-black text-cyan-400 mt-1">
                    ${formatUsdcx(memory.payments.filter((p) => p.status === "settled").reduce((acc, p) => acc + (p.amountUsdcx || 0), 0))}
                  </span>
                  <span className="text-[9px] text-slate-600 mt-1">JIT micro-loans outstanding</span>
                </div>
              </div>
            </div>
          </GlassCard>

          {/* Decision Engine Logs */}
          <div className="flex flex-col gap-2">
            <span className="text-[10px] tracking-wider text-slate-500 uppercase font-black px-1">
              Decision Logs (Visible Gatekeeper)
            </span>
            <div className="max-h-[220px] overflow-y-auto flex flex-col gap-3">
              {decisions.length === 0 ? (
                <GlassCard>
                  <p className="text-[10px] text-slate-600 p-4 text-center font-bold">
                    NO ECONOMIC DECISIONS RECORDED YET
                  </p>
                </GlassCard>
              ) : (
                decisions.map((dec) => (
                  <GlassCard
                    key={dec.id}
                    accentColor={dec.approved ? "#10b981" : "#f43f5e"}
                    className="border-slate-800/80 bg-slate-950/40"
                  >
                    <div className="p-3.5 flex flex-col gap-2">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] text-slate-400 font-bold uppercase">
                          Tool approval: {dec.tool}
                        </span>
                        <span
                          className={`text-[9px] font-black px-2 py-0.5 rounded border ${
                            dec.approved
                              ? "bg-emerald-950/20 text-emerald-400 border-emerald-800/40"
                              : "bg-red-950/20 text-red-400 border-red-800/40"
                          }`}
                        >
                          {dec.approved ? "APPROVED" : "BLOCKED"}
                        </span>
                      </div>
                      <p className="text-[10px] leading-relaxed text-slate-500 font-medium bg-slate-950/60 p-2 rounded border border-slate-900/80">
                        {dec.reason}
                      </p>
                    </div>
                  </GlassCard>
                ))
              )}
            </div>
          </div>

          {/* Tool Calls Ledger */}
          <div className="flex flex-col gap-2">
            <span className="text-[10px] tracking-wider text-slate-500 uppercase font-black px-1">
              Tool Invocation Ledger
            </span>
            <div className="max-h-[260px] overflow-y-auto flex flex-col gap-3">
              {toolCalls.length === 0 ? (
                <GlassCard>
                  <p className="text-[10px] text-slate-600 p-4 text-center font-bold">
                    NO ACTIVE TOOL INVOCATIONS
                  </p>
                </GlassCard>
              ) : (
                toolCalls.map((tc, i) => (
                  <GlassCard key={i} className="border-slate-900 bg-slate-950/40">
                    <div className="p-3.5 flex flex-col gap-2.5">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-cyan-400 uppercase">
                          {tc.tool}()
                        </span>
                        <span
                          className={`text-[8px] font-black px-1.5 py-0.5 rounded border uppercase ${
                            tc.status === "success"
                              ? "bg-emerald-950/20 text-emerald-400 border-emerald-800/40"
                              : tc.status === "failed"
                              ? "bg-red-950/20 text-red-400 border-red-800/40"
                              : "bg-amber-950/20 text-amber-400 border-amber-800/40 animate-pulse"
                          }`}
                        >
                          {tc.status}
                        </span>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-2 text-[9px] font-mono leading-relaxed">
                        <div className="bg-slate-950/80 p-2 rounded border border-slate-900 flex flex-col gap-1">
                          <span className="text-slate-500 uppercase tracking-widest font-black text-[7px]">Arguments</span>
                          <pre className="text-slate-400 overflow-x-auto whitespace-pre-wrap">
                            {JSON.stringify(tc.args, null, 2)}
                          </pre>
                        </div>
                        <div className="bg-slate-950/80 p-2 rounded border border-slate-900 flex flex-col gap-1">
                          <span className="text-slate-500 uppercase tracking-widest font-black text-[7px]">Result</span>
                          <pre className="text-slate-400 overflow-x-auto whitespace-pre-wrap">
                            {tc.result ? JSON.stringify(tc.result, null, 2) : "executing..."}
                          </pre>
                        </div>
                      </div>
                    </div>
                  </GlassCard>
                ))
              )}
            </div>
          </div>

          {/* Memory Inspector */}
          <GlassCard>
            <div className="p-4 flex flex-col gap-3">
              <span className="text-[10px] tracking-wider text-slate-500 uppercase font-black">
                Agent Memory Store
              </span>
              
              <div className="flex flex-col gap-2">
                <div className="bg-slate-950/80 p-2.5 rounded border border-slate-900 text-[10px] flex justify-between items-center">
                  <span className="text-slate-400">Preferred provider:</span>
                  <span className="font-bold text-cyan-400">{memory.preferredProviders["dependency-scan"]}</span>
                </div>
                
                <div className="bg-slate-950/80 p-2.5 rounded border border-slate-900 flex flex-col gap-1.5">
                  <span className="text-slate-500 text-[9px]">PROVIDER RELIABILITY METRICS:</span>
                  <div className="flex flex-col gap-1">
                    {Object.entries(memory.providerReliability).map(([provider, stat]) => (
                      <div key={provider} className="flex justify-between text-[10px]">
                        <span className="text-slate-400">{provider}:</span>
                        <span className="font-bold">
                          <span className="text-emerald-400">{stat.successes} ok</span>
                          {" / "}
                          <span className="text-red-400">{stat.failures} failed</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </GlassCard>

          {/* Final Summary Card */}
          {agentSummary && (
            <GlassCard accentColor="#10b981">
              <div className="p-4 flex flex-col gap-2">
                <span className="text-[10px] text-emerald-400 font-black tracking-widest uppercase">
                  EXECUTION REPORT SUMMARY
                </span>
                <p className="text-xs text-slate-300 leading-relaxed font-mono">
                  {agentSummary}
                </p>
              </div>
            </GlassCard>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <GlassCard accentColor="#f43f5e">
              <div className="p-4 flex flex-col gap-2">
                <span className="text-[10px] text-red-400 font-black tracking-widest uppercase">
                  AGENT RUN TERMINATED
                </span>
                <p className="text-xs text-red-300 leading-relaxed font-mono">
                  {errorMsg}
                </p>
                <Button variant="ghost" size="sm" onClick={resetAgent} className="mt-2 text-xs self-start">
                  Reset Agent State
                </Button>
              </div>
            </GlassCard>
          )}
        </div>
      </main>
    </div>
  );
}
