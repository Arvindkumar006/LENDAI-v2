import { GeminiClient } from "@/lib/agents/gemini";
import { MemoryStore } from "@/lib/agents/memory";
import { Coordinator } from "@/lib/agents/coordinator";
import { globalRegistry } from "@/lib/agents/tool-registry";
import { paymentTools } from "./payment-adapter";
import { gitlabMcpTools } from "./gitlab-mcp";
import { CoordinatorEvent } from "@/lib/agents/types";

// Register all tools into the global registry
paymentTools.forEach((tool) => globalRegistry.register(tool));
gitlabMcpTools.forEach((tool) => globalRegistry.register(tool));

export class AgentRuntime {
  private geminiClient: GeminiClient;
  private memoryStore: MemoryStore;

  constructor() {
    this.geminiClient = new GeminiClient();
    this.memoryStore = new MemoryStore();
  }

  /**
   * Triggers an autonomous coordinator session for a given prompt.
   */
  async runSession(
    prompt: string,
    onEvent: (event: CoordinatorEvent) => void
  ): Promise<void> {
    const coordinator = new Coordinator(
      this.geminiClient,
      this.memoryStore,
      globalRegistry,
      onEvent
    );

    await coordinator.runGoal(prompt);
  }

  /**
   * Resets the agent's memory (useful for demo resets).
   */
  async resetMemory(): Promise<void> {
    await this.memoryStore.reset();
  }
}

// Global runtime instance
export const globalRuntime = new AgentRuntime();
