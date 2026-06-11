import { GeminiClient } from "./gemini";
import { MemoryState, ExecutionPlan, PlanStep } from "./types";

export class Planner {
  constructor(private gemini: GeminiClient) {}

  /**
   * Generates a step-by-step ExecutionPlan for the given prompt based on memory context.
   */
  async generatePlan(prompt: string, memory: MemoryState): Promise<ExecutionPlan> {
    const systemInstruction = `
You are the Planning Engine of Lend402 AI, an autonomous economic coordinator.
Decompose the user's high-level goal into a sequential array of executable steps.
Each step should look like:
{
  "id": "step-X",
  "label": "Short Action Title",
  "sub": "Longer explanation of what occurs",
  "status": "pending",
  "tool": "toolNameOrNull",
  "retryCount": 0
}

Available tools you can assign to a step:
1. "fetchRepositoryStatus": Reads repo code status.
2. "checkCollateral": Evaluates sBTC collateral and estimates costs.
3. "borrowAndPay": Locks sBTC collateral to JIT borrow USDCx and settles payment.
4. "repay": Repays outstanding JIT loans.
5. "createIssue": Creates a tracking ticket in GitLab.
6. "triggerPipeline": Fires GitLab deployment pipeline.
7. "readPipelineResult": Verifies pipeline completion.
8. "summarizeFailures": If a pipeline fails, summarizes the errors.

Preferred provider for dependency-scan is currently: "${memory.preferredProviders["dependency-scan"] || "merchant-vault-A"}".
If the preferred provider is "merchant-vault-B", explicitly assign payment to merchant-vault-B.

Your output must be a valid JSON matching this schema:
{
  "steps": [
    ...steps
  ]
}
Return ONLY JSON. No explanation, no backticks, no markdown.
`;

    const userPrompt = `
User request: "${prompt}"
Active memory payments log has: ${memory.payments.length} past payments.
Budget spent: ${memory.budgetSpent / 1e6} USDCx / limit ${memory.budgetLimit / 1e6} USDCx.
Generate the execution plan.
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
      const plan = JSON.parse(jsonStr) as ExecutionPlan;
      
      if (!plan || !Array.isArray(plan.steps)) {
        throw new Error("Plan generated has invalid format");
      }

      return plan;
    } catch (err) {
      console.warn("Failed to generate plan via Gemini, using fallback plan:", (err as Error).message);
      return this.getFallbackPlan(prompt, memory);
    }
  }

  /**
   * Clean up raw Gemini strings (strip markdown code blocks if any).
   */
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
   * Fallback execution plans based on matching prompt text.
   */
  private getFallbackPlan(prompt: string, memory: MemoryState): ExecutionPlan {
    const text = prompt.toLowerCase();
    const preferredProvider = memory.preferredProviders["dependency-scan"] || "merchant-vault-B";

    // 1. Deploy Frontend -> 4 steps
    if (text.includes("frontend")) {
      return {
        steps: [
          {
            id: "step-1",
            label: "Verify Assets",
            sub: "Analyze frontend branch and static code assets build files",
            status: "pending",
            tool: "fetchRepositoryStatus",
            retryCount: 0,
          },
          {
            id: "step-2",
            label: "Estimate CDN Cost",
            sub: "Estimate distribution cost on JIT registry index",
            status: "pending",
            tool: "checkCollateral",
            retryCount: 0,
          },
          {
            id: "step-3",
            label: "JIT Collateral Payment",
            sub: "Lock sBTC to settle premium deployment distribution",
            status: "pending",
            tool: "borrowAndPay",
            retryCount: 0,
          },
          {
            id: "step-4",
            label: "Trigger Static Deploy",
            sub: "Run deployment build trigger pipeline on GitLab master branch",
            status: "pending",
            tool: "triggerPipeline",
            retryCount: 0,
          },
        ],
      };
    }

    // 2. Deploy Backend -> 7 steps
    if (text.includes("backend")) {
      return {
        steps: [
          {
            id: "step-1",
            label: "Verify Backend Repo",
            sub: "Analyze repository status and verify environment configs",
            status: "pending",
            tool: "fetchRepositoryStatus",
            retryCount: 0,
          },
          {
            id: "step-2",
            label: "Estimate DB Cost",
            sub: "Query JIT collateral cost to spin up container database",
            status: "pending",
            tool: "checkCollateral",
            retryCount: 0,
          },
          {
            id: "step-3",
            label: "JIT Database Payment",
            sub: `Settle database micro-loan with provider ${preferredProvider}`,
            status: "pending",
            tool: "borrowAndPay",
            retryCount: 0,
          },
          {
            id: "step-4",
            label: "Log Deployment Ticket",
            sub: "Open backend release pipeline tracking issue",
            status: "pending",
            tool: "createIssue",
            retryCount: 0,
          },
          {
            id: "step-5",
            label: "Trigger Container Build",
            sub: "Start backend pipeline build on branch master",
            status: "pending",
            tool: "triggerPipeline",
            retryCount: 0,
          },
          {
            id: "step-6",
            label: "Monitor Health Probe",
            sub: "Poll container health state to ensure success",
            status: "pending",
            tool: "readPipelineResult",
            retryCount: 0,
          },
          {
            id: "step-7",
            label: "Repay JIT Loan",
            sub: "Clear outstanding USDCx loan balance to unlock locked sBTC",
            status: "pending",
            tool: "repay",
            retryCount: 0,
          },
        ],
      };
    }

    // 3. Security Audit -> 5 steps
    if (text.includes("security") || text.includes("audit") || text.includes("scan")) {
      return {
        steps: [
          {
            id: "step-1",
            label: "Verify Source Signatures",
            sub: "Read repository state and checksum signatures",
            status: "pending",
            tool: "fetchRepositoryStatus",
            retryCount: 0,
          },
          {
            id: "step-2",
            label: "Check Scan Gating",
            sub: "Evaluate query cost of premium dependency vulnerability scan check",
            status: "pending",
            tool: "checkCollateral",
            retryCount: 0,
          },
          {
            id: "step-3",
            label: "JIT Scan Payment",
            sub: `Lock sBTC and execute JIT borrow of 500,000 micro-USDCx for scan`,
            status: "pending",
            tool: "borrowAndPay",
            retryCount: 0,
          },
          {
            id: "step-4",
            label: "Create Security Audit Issue",
            sub: "Create a tracking issue ticket inside GitLab repository",
            status: "pending",
            tool: "createIssue",
            retryCount: 0,
          },
          {
            id: "step-5",
            label: "Summarize Vulnerabilities",
            sub: "Generate detailed vulnerability audit logs reports summaries",
            status: "pending",
            tool: "summarizeFailures",
            retryCount: 0,
          },
        ],
      };
    }

    // 4. Market Data -> 3 steps
    if (text.includes("market") || text.includes("data") || text.includes("premium")) {
      return {
        steps: [
          {
            id: "step-1",
            label: "Verify Feed Cost",
            sub: "Check JIT collateral rates to query premium market feed API",
            status: "pending",
            tool: "checkCollateral",
            retryCount: 0,
          },
          {
            id: "step-2",
            label: "JIT Feed Purchase",
            sub: "JIT borrow USDCx and settle price query paywall transaction",
            status: "pending",
            tool: "borrowAndPay",
            retryCount: 0,
          },
          {
            id: "step-3",
            label: "Repay Feed Credit",
            sub: "Repay borrow balance to release locked sBTC collateral",
            status: "pending",
            tool: "repay",
            retryCount: 0,
          },
        ],
      };
    }

    // Fallback Deploy my production service (6 steps)
    return {
      steps: [
        {
          id: "step-1",
          label: "Analyze Request",
          sub: "Parse deployment requirements and read repository status",
          status: "pending",
          tool: "fetchRepositoryStatus",
          retryCount: 0,
        },
        {
          id: "step-2",
          label: "Estimate Security Cost",
          sub: `Evaluate scan cost on provider ${preferredProvider}`,
          status: "pending",
          tool: "checkCollateral",
          retryCount: 0,
        },
        {
          id: "step-3",
          label: "JIT Collateral Payment",
          sub: `Lock sBTC and execute JIT borrow of 500,000 micro-USDCx for scan`,
          status: "pending",
          tool: "borrowAndPay",
          retryCount: 0,
        },
        {
          id: "step-4",
          label: "Initialize GitLab issue",
          sub: "Log tracking ticket for release run",
          status: "pending",
          tool: "createIssue",
          retryCount: 0,
        },
        {
          id: "step-5",
          label: "Trigger CI/CD Pipeline",
          sub: "Execute pipeline trigger on gitlab master branch",
          status: "pending",
          tool: "triggerPipeline",
          retryCount: 0,
        },
        {
          id: "step-6",
          label: "Confirm Deployment Status",
          sub: "Poll pipeline result to ensure success",
          status: "pending",
          tool: "readPipelineResult",
          retryCount: 0,
        },
      ],
    };
  }
}
