import { getRedis } from "@/lib/redis";
import { MemoryState, AgentMessage, PaymentRecord } from "./types";

const REDIS_MEMORY_KEY = "lend402:agent:memory";

export class MemoryStore {
  private memory: MemoryState = {
    history: [],
    payments: [],
    merchantTrust: {},
    budgetLimit: 50_000_000, // $50.00 USDCx
    budgetSpent: 0,
    providerReliability: {
      "gitlab-mcp": { successes: 5, failures: 0 },
      "merchant-vault-A": { successes: 4, failures: 2 },
      "merchant-vault-B": { successes: 8, failures: 0 },
    },
    preferredProviders: {
      "dependency-scan": "merchant-vault-B", // Auto-selected because vault-A failed twice
    },
  };

  constructor() {
    this.load();
  }

  /**
   * Loads memory state from Redis or falls back to in-memory defaults.
   */
  async load(): Promise<MemoryState> {
    try {
      const redis = getRedis();
      const val = await redis.get(REDIS_MEMORY_KEY);
      if (val) {
        this.memory = JSON.parse(val);
      }
    } catch {
      // Redis not configured or down — fallback to in-memory state
    }
    return this.memory;
  }

  /**
   * Persists memory state to Redis.
   */
  async save(): Promise<void> {
    try {
      const redis = getRedis();
      await redis.set(REDIS_MEMORY_KEY, JSON.stringify(this.memory));
    } catch {
      // Redis write failed — keep in-memory only
    }
  }

  getMemory(): MemoryState {
    return this.memory;
  }

  async addMessage(msg: AgentMessage): Promise<void> {
    this.memory.history.push(msg);
    // Keep history from ballooning too much (cap at 50 messages)
    if (this.memory.history.length > 50) {
      this.memory.history.shift();
    }
    await this.save();
  }

  async addPayment(payment: PaymentRecord): Promise<void> {
    this.memory.payments.push(payment);
    this.memory.budgetSpent += payment.amountUsdcx;
    
    // Update merchant trust index
    const m = payment.merchant;
    this.memory.merchantTrust[m] = (this.memory.merchantTrust[m] || 0) + 1;

    // Track in collateral history (implicit)
    await this.save();
  }

  async updateProviderReliability(provider: string, success: boolean): Promise<void> {
    if (!this.memory.providerReliability[provider]) {
      this.memory.providerReliability[provider] = { successes: 0, failures: 0 };
    }
    if (success) {
      this.memory.providerReliability[provider].successes++;
    } else {
      this.memory.providerReliability[provider].failures++;
    }

    // Dynamic routing: if provider A has high failures, swap preferred to provider B
    if (provider === "merchant-vault-A" && this.memory.providerReliability[provider].failures >= 2) {
      this.memory.preferredProviders["dependency-scan"] = "merchant-vault-B";
    }

    await this.save();
  }

  async reset(): Promise<void> {
    this.memory = {
      history: [],
      payments: [],
      merchantTrust: {},
      budgetLimit: 50_000_000,
      budgetSpent: 0,
      providerReliability: {
        "gitlab-mcp": { successes: 5, failures: 0 },
        "merchant-vault-A": { successes: 4, failures: 2 },
        "merchant-vault-B": { successes: 8, failures: 0 },
      },
      preferredProviders: {
        "dependency-scan": "merchant-vault-B",
      },
    };
    await this.save();
  }
}
