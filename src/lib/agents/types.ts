export interface AgentMessage {
  role: "user" | "model" | "system";
  content: string;
  timestamp: number;
}

export type StepStatus = "pending" | "running" | "completed" | "failed";

export interface PlanStep {
  id: string;
  label: string;
  sub: string;
  status: StepStatus;
  tool?: string;
  retryCount: number;
  error?: string;
  startTime?: number;
  endTime?: number;
  duration?: number;
  decisionRationale?: string;
  observation?: string;
  reflection?: string;
  result?: any;
}

export interface ExecutionPlan {
  steps: PlanStep[];
}

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  output?: Record<string, unknown>;
  status: "running" | "success" | "failed";
  timestamp: number;
}

export interface PaymentRecord {
  txid: string;
  amountUsdcx: number;
  collateralSbtc: number;
  merchant: string;
  timestamp: number;
  status: "pending" | "settled" | "repaid";
}

export interface MemoryState {
  history: AgentMessage[];
  payments: PaymentRecord[];
  merchantTrust: Record<string, number>; // rating or count of successful payments
  budgetLimit: number; // in USDCx (micro-units, 1 USDCx = 1,000,000)
  budgetSpent: number;
  providerReliability: Record<string, { successes: number; failures: number }>;
  preferredProviders: Record<string, string>; // task/service category -> provider address
}

export type CoordinatorEventType =
  | "AGENT_THINKING"
  | "PLAN_CREATED"
  | "STEP_STARTED"
  | "STEP_COMPLETED"
  | "STEP_FAILED"
  | "DECISION_MADE"
  | "TOOL_CALLING"
  | "TOOL_COMPLETED"
  | "TOOL_FAILED"
  | "MEMORY_UPDATED"
  | "AGENT_FINISHED"
  | "AGENT_ERROR";

export interface CoordinatorEvent {
  type: CoordinatorEventType;
  timestamp: number;
  data: Record<string, unknown>;
}
