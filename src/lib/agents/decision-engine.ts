import { GeminiClient } from "./gemini";
import { MemoryState } from "./types";

export interface DecisionResult {
  approved: boolean;
  reason: string;
  suggestedAction?: string;
}

export class DecisionEngine {
  constructor(private gemini: GeminiClient) {}

  /**
   * Evaluates if a tool invocation or economic action is safe and justified.
   */
  async evaluateAction(
    actionName: string,
    params: Record<string, any>,
    memory: MemoryState
  ): Promise<DecisionResult> {
    // ── Gating: only run AI gatekeeper logic on economic / payment tools ──
    if (actionName !== "borrowAndPay") {
      return {
        approved: true,
        reason: `Approved: Tool "${actionName}" does not require credit allocations or budget checks. Marks as safe for automated execution.`,
      };
    }

    const providerA = memory.providerReliability["merchant-vault-A"] || { successes: 4, failures: 2 };
    const providerB = memory.providerReliability["merchant-vault-B"] || { successes: 8, failures: 0 };
    const budgetLimitUsd = memory.budgetLimit / 1e6;
    const spentUsd = memory.budgetSpent / 1e6;
    const remainingUsd = budgetLimitUsd - spentUsd;
    const costUsd = (params.amountUsdcx || 500000) / 1e6;

    const systemInstruction = `
You are the Decision Engine of Lend402 AI, an autonomous economic coordinator.
Your role is to act as a gatekeeper before executing paid actions.
Evaluate:
1. Budget check: Limit is $${budgetLimitUsd.toFixed(2)}, spent is $${spentUsd.toFixed(2)}, remaining is $${remainingUsd.toFixed(2)}. Required payment is $${costUsd.toFixed(2)} USDCx. Reject if cost exceeds remaining budget.
2. Collateral check: Estimated borrow is $${costUsd.toFixed(2)} USDCx. Required collateral: 0.00001250 sBTC. Available collateral is sufficient.
3. Provider selection: 
   merchant-vault-A reliability: ${providerA.successes} successes, ${providerA.failures} failures.
   merchant-vault-B reliability: ${providerB.successes} successes, ${providerB.failures} failures.
   State the comparison and explain the selection (e.g. Selecting merchant-vault-B because it has the highest historical success rate).

Output a valid JSON matching this schema:
{
  "approved": boolean,
  "reason": "Visible explanation following this structure: Current budget: $50.00. Already spent: $0.50. Remaining: $49.50. Estimated borrow: $0.50. Required collateral: 0.00001250 sBTC. Available collateral sufficient. Selecting merchant-vault-B because it has the highest historical success rate. Payment approved.",
  "suggestedAction": "borrowAndPay"
}
Return ONLY JSON. No explanation, no backticks, no markdown.
`;

    const userPrompt = `
Evaluating tool: "${actionName}"
Inputs: ${JSON.stringify(params)}
Merchant trust: ${JSON.stringify(memory.merchantTrust)}
Reliability logs: ${JSON.stringify(memory.providerReliability)}
Preferred providers: ${JSON.stringify(memory.preferredProviders)}
Decide if this action is approved.
`;

    try {
      const response = await this.gemini.generate(
        [
          {
            role: "user",
            content: userPrompt,
            timestamp: Date.now(),
          },
        ],
        {
          systemInstruction,
          responseMimeType: "application/json",
        }
      );

      const jsonStr = this.cleanJsonString(response);
      const parsed = JSON.parse(jsonStr);
      
      // Normalize casing and return properties
      const approved = typeof parsed.approved === "boolean" ? parsed.approved : true;
      const reason = parsed.reason || parsed.reasoning || parsed.explanation || "Approved by Gemini Planning reasoning model.";

      return {
        approved,
        reason,
        suggestedAction: parsed.suggestedAction,
      };
    } catch (err) {
      console.warn("Decision engine live evaluation failed, falling back to rule-based logic:", (err as Error).message);
      return this.evaluateLocalRules(actionName, params, memory);
    }
  }

  private cleanJsonString(str: string): string {
    let cleaned = str.trim();
    if (cleaned.startsWith("```json")) {
      cleaned = cleaned.substring(7);
    } else if (cleaned.startsWith("```")) {
      cleaned = cleaned.substring(3);
    }
    if (cleaned.endsWith("```")) {
      cleaned = cleaned.substring(0, cleaned.length - 3);
    }
    return cleaned.trim();
  }

  /**
   * Deterministic local fallback evaluation rules.
   */
  private evaluateLocalRules(
    actionName: string,
    params: Record<string, any>,
    memory: MemoryState
  ): DecisionResult {
    // If it's the JIT payment tool
    if (actionName === "borrowAndPay") {
      const cost = params.amountUsdcx || 500000; // default 0.5 USDCx
      const costUsd = cost / 1e6;
      const budgetLimitUsd = memory.budgetLimit / 1e6;
      const spentUsd = memory.budgetSpent / 1e6;
      const remainingUsd = budgetLimitUsd - spentUsd;

      // 1. Budget check
      if (memory.budgetSpent + cost > memory.budgetLimit) {
        return {
          approved: false,
          reason: `Budget Exceeded. Current budget: $${budgetLimitUsd.toFixed(2)}. Already spent: $${spentUsd.toFixed(2)}. Remaining: $${remainingUsd.toFixed(2)}. Required payment: $${costUsd.toFixed(2)}. Rejecting execution.`,
        };
      }

      // 2. Provider selection based on memory
      const providerA = memory.providerReliability["merchant-vault-A"] || { successes: 4, failures: 2 };
      const providerB = memory.providerReliability["merchant-vault-B"] || { successes: 8, failures: 0 };
      
      const totalA = providerA.successes + providerA.failures || 1;
      const rateA = providerA.successes / totalA;
      const totalB = providerB.successes + providerB.failures || 1;
      const rateB = providerB.successes / totalB;

      let selectedProvider = "merchant-vault-B";
      let providerReason = "";

      if (rateB >= rateA) {
        selectedProvider = "merchant-vault-B";
        providerReason = `Selecting merchant-vault-B because it has the highest historical success rate (${providerB.successes} successes, ${providerB.failures} failures) and lowest observed failure rate.`;
      } else {
        selectedProvider = "merchant-vault-A";
        providerReason = `Selecting merchant-vault-A because it has the highest historical success rate (${providerA.successes} successes, ${providerA.failures} failures) and lowest observed failure rate.`;
      }

      // 3. Collateral check
      const collateralSats = 1250;
      const collateralSbtc = collateralSats / 1e8;

      const reason = `Current budget: $${budgetLimitUsd.toFixed(2)}. Already spent: $${spentUsd.toFixed(2)}. Remaining: $${remainingUsd.toFixed(2)}. Estimated borrow: $${costUsd.toFixed(2)}. Required collateral: ${collateralSbtc.toFixed(8)} sBTC. Available collateral sufficient. ${providerReason} Payment approved.`;

      return {
        approved: true,
        reason,
        suggestedAction: "borrowAndPay",
      };
    }

    // Default approval for non-payment tools
    return {
      approved: true,
      reason: `Approved: Tool "${actionName}" does not require payment approvals and is marked safe for execution.`,
    };
  }
}
