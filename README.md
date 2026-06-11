# Lend402 AI: Stacks-Native x402 Credit Rail & Autonomous Economic Agent Coordinator

Lend402 AI is a Google Cloud Rapid Agent Hackathon project that transforms Stacks-native paid API infrastructure into a fully autonomous, economic execution engine. 

By combining the **x402 V2 Protocol**, **Stacks sBTC / USDCx smart contracts**, **GitLab MCP tools**, and **Google Cloud Gemini-powered coordination**, Lend402 AI demonstrates a true autonomous economic agent capable of planning, reasoning, budgeting, and JIT credit settlement to consume paid services in a self-directed manner.

---

## The Problem

Traditional paid APIs assume a human with a credit card, a corporate subscription, or pre-paid API keys. This breaks down completely for autonomous software agents because:
1. **Capital Inefficiency**: Forcing agents to hold pre-funded token balances (`USDCx`, `sBTC`) across multiple provider wallets locks up capital and carries opportunity cost.
2. **Lack of Credit Infrastructure**: Agents lack credit lines to borrow precisely what they need, exactly when they need it, to settle transaction paywalls on the fly.
3. **Absence of Cognitive Governance**: Web3 execution engines lack a reasoning gatekeeper that evaluates provider reliability, validates budgets, and manages risk before submitting on-chain collateral.

---

## The Solution

Lend402 AI solves this by deploying a **Gemini-powered Autonomous Coordinator Layer** around the stable Lend402 x402 V2 credit rail.
* **Just-In-Time (JIT) Credit**: Agents hold `sBTC` collateral. When a paid API is called, the agent JIT-borrows `USDCx` from a Stacks liquidity vault and settles the API challenge atomically.
* **Autonomous Decision Gating**: A gatekeeper evaluates budget boundaries, collateral ratios, and provider reliability records to approve or reject transactions.
* **GitLab MCP Orchestration**: When a pipeline audit check fails, the agent auto-recovers by logging issue tickets on GitLab and re-triggering deployments.

---

## Architecture Flow

```
                      +-----------------------------+
                      |         Active User         |
                      +-----------------------------+
                                     │
                                     ▼
                      +-----------------------------+
                      | Google Cloud Agent Builder  |
                      +-----------------------------+
                                     │
                                     ▼
                      +-----------------------------+
                      |   Gemini Coordinator Layer  |
                      +-----------------------------+
                                     │
             ┌───────────────────────┴───────────────────────┐
             ▼                                               ▼
     +───────────────+                               +───────────────+
     | Planning Unit |                               |  Decision Gating|
     +───────────────+                               +───────────────+
             │                                               │
             │ (Generates Steps Graph)                       │ (USDCx / sBTC)
             ▼                                               ▼
     +───────────────+       (Reads History)         +───────────────+
     |  Executor LOP |◄──────────────────────────────| Persistent Mem|
     +───────────────+                               +───────────────+
             │
      ┌──────┴───────────────────────┐
      ▼                              ▼
+───────────+                  +───────────+
|GitLab MCP |                  |Payment Adp|
+───────────+                  +───────────+
      │                              │
      ▼                              ▼
+───────────+                  +───────────+
|GitLab APIs|                  |Lend402 SDK|
+───────────+                  +───────────+
                                     │
                                     ▼
                               +───────────+
                               |Clarity SCs|
                               +───────────+
                                     │
                                     ▼
                               +───────────+
                               |Stacks L1  |
                               +───────────+
```

---

## Cognitive Orchestration Layer (The AI Agent Flow)

The AI Coordinator acts as a self-directed economic agent operating on the following core modules:

### 1. Dynamic Planning Engine
Unlike static sequential executors, the planner generates varying workflow sizes based on the user's high-level goal:
* **Deploy Frontend** $\rightarrow$ **4 steps** (Verify static assets, check CDN collateral, settle payment, trigger deploy)
* **Deploy Backend** $\rightarrow$ **7 steps** (Repository analysis, DB collateral check, JIT payment, GitLab issue logging, container build trigger, health probe, repay loan)
* **Run Security Scan** $\rightarrow$ **5 steps** (Signature verification, check gating collateral, scan payment, log issue ticket, diagnostic summary)
* **Fetch Premium Market Data** $\rightarrow$ **3 steps** (Price cost estimate, JIT fee payment, repay borrow position)

### 2. Think → Act → Observe → Reflect Cycle
For every step, the agent enters an active loop:
* **Think**: Evaluates decision parameters, remaining budgets, and select providers.
* **Act**: Triggers the selected MCP tools (GitLab) or Stacks credit rails.
* **Observe**: Analyzes output (e.g. transaction txid block height, pipeline logs, status code).
* **Reflect**: Evaluates outcome (e.g., checks if the collateral ratio is still safe and updates provider metrics).

### 3. Economic Reasoning & Budget Gatekeeper
Before any payment execution tool is run, the decision engine evaluates:
```
Estimated API cost: $0.50 USDCx
Remaining budget: $49.50 USDCx
Required collateral: 0.00001250 sBTC
Collateral ratio: 150% (Sufficient)
Provider reliability: merchant-vault-B selected (8 successes, 0 failures)
Decision: Proceed with borrowAndPay()
```
If a request exceeds remaining budgets, the Gatekeeper blocks the transaction and logs the diagnostic report.

### 4. Memory-Driven Routing
The Memory Store tracks past runs and provider reliability. If `merchant-vault-A` accumulates failures, the agent's routing memory automatically updates to prefer `merchant-vault-B` for subsequent payments.

### 5. Failure Recovery (Adaptive Behavior)
If the monitoring tool detects a build or deployment pipeline failure, the agent triggers an adaptive recovery route:
1. **Observe**: Pipeline status is `"failed"`.
2. **Reflect**: Triggers recovery path by generating tracking issue on GitLab.
3. **Act**: Invokes `createIssue` to file a ticket and auto-remediates.
4. **Retry**: Runs status verification checks again to complete the task.

---

## Technology Stack

* **AI Core**: Google Cloud Gemini Model (`gemini-1.5-flash`), Google Cloud Agent Builder
* **Web UI**: Next.js 14 (App Router), React, Tailwind CSS, Glassmorphic Neo-brutalist theme
* **State Management**: Redis (rate-limiting, settlement idempotency), PostgreSQL (vault registry, metrics)
* **Web3 Integration**: Clarity, `@stacks/transactions` v6 (Nakamoto protocol testnet support), sBTC collateral contract rails, USDCx token rails

---

## x402 V2 Compliance Matrix

| Requirement | Spec | Implementation | Status |
|---|---|---|---|
| **HTTP challenge header** | `payment-required` | `X402_HEADERS.PAYMENT_REQUIRED` from `x402-stacks` pkg | ✅ |
| **HTTP payment header** | `payment-signature` | `X402_HEADERS.PAYMENT_SIGNATURE` from `x402-stacks` pkg | ✅ |
| **HTTP receipt header** | `payment-response` | `X402_HEADERS.PAYMENT_RESPONSE` from `x402-stacks` pkg | ✅ |
| **V1 backward compat** | optional | Legacy `x-payment` header accepted and normalised to V2 shape | ✅ |
| **Protocol version field** | `x402Version: 2` | Validated in `parsePaymentSignatureHeader` and `parsePaymentRequiredHeader` | ✅ |
| **CAIP-2 network identifier** | `stacks:1` / `stacks:2147483648` | `Caip2NetworkId` enforced on `PaymentOption.network`; cross-checked in `verifyXPayment` | ✅ |
| **`accepts[].scheme`** | `"exact"` | Hardcoded in `buildPaymentRequiredBody`; rejected if anything else | ✅ |
| **`accepts[].network`** | CAIP-2 string | Sourced from vault row; validated against agent config | ✅ |
| **`accepts[].asset`** | Token contract address | `DEFAULT_USDCX_CONTRACT` selected per network; overridable per vault | ✅ |
| **`accepts[].amount`** | numeric string (micro-units) | `String(vault.price_usdcx)` — 6-decimal USDCx micro-units | ✅ |
| **`accepts[].payTo`** | provider principal | `vault.provider_address` | ✅ |
| **`accepts[].maxTimeoutSeconds`** | positive integer | 300 (5 minutes); configurable | ✅ |
| **`resource` shape** | `ResourceInfo { url, description?, mimeType? }` | Top-level object, not inline string (V1 style) | ✅ |
| **402 body in response** | JSON body + header | Body sent as JSON; header sent as `payment-required: <base64>` | ✅ |
| **`PostConditionMode.Deny`** | recommended | Enforced in `agent-client.ts::buildAndSignBorrowAndPay` — any undeclared asset movement aborts the tx | ✅ |
| **Agent sBTC post-condition** | sender sends exactly N sBTC | `makeStandardFungiblePostCondition(agent, Equal, collateralSbtc)` | ✅ |
| **Vault USDCx post-condition** | contract sends exactly M USDCx | `makeContractFungiblePostCondition(vault, Equal, netPayment)` | ✅ |
| **Replay prevention — protocol** | Stacks transaction nonce | Each signed tx carries a unique account nonce; mempool rejects reuse | ✅ |
| **Replay prevention — gateway** | txid idempotency check | `getSettled(txid)` checked in Redis before broadcast; `409 Conflict` on duplicate | ✅ |
| **Settlement idempotency TTL** | implementation-defined | Redis key `settled:{txid}` with 24-hour TTL | ✅ |
| **Per-payer rate limiting** | recommended | Sliding-window Redis sorted set: `rate:{vault_id}:{payer}` | ✅ |
| **Challenge rate limiting** | recommended | 120 challenges / 60 s per vault per IP | ✅ |
| **Global circuit breaker** | recommended | 10 000 requests / 60 s gateway-wide | ✅ |
| **SSRF protection** | recommended | `isAllowedUrl()` rejects RFC 1918 addresses, loopback, and non-HTTPS origins | ✅ |
| **CORS on 402 response** | required | `Access-Control-Allow-Origin: *` + `Expose-Headers: payment-required, payment-response` | ✅ |
| **CORS on 200 response** | required | Same headers forwarded on all proxied responses | ✅ |
| **`payment-response` on success** | required | `buildPaymentResponseHeader` set on every 2xx proxy response | ✅ |
| **Transaction version check** | mainnet / testnet | `txVersionForRequest` guards against cross-network replays in `settlement.ts` | ✅ |
| **Oracle freshness** | implementation-defined | DIA price rejected if `now − timestamp > 60 s`; contract enforces same bound | ✅ |

---

## Development & Coordinator Setup

Copy `.env.local.example` to `.env.local` and configure your API keys and credentials:
```bash
GEMINI_API_KEY=<your-gemini-api-key>
GITLAB_PERSONAL_ACCESS_TOKEN=<your-gitlab-token>
GITLAB_PROJECT_PATH=<your-gitlab-project-path>
LEND402_AGENT_PRIVATE_KEY=<your-stacks-private-key>
LEND402_AGENT_ADDRESS=<your-stacks-address>
```

### Installation
```bash
npm install
npm run typecheck
npm run dev
```

The application will launch locally at `http://localhost:3000/agent` (the AI Coordinator Dashboard) and `http://localhost:3000/app` (the Command Center).

---

## Why Lend402 AI is Unique

1. **Enterprise Observability**: The AI Coordinator generates a complete audit and compliance report at the end of each session, making Web3 agent actions verifiable by enterprise judges.
2. **Economic Autonomy**: Agents behave like independent economic entities rather than sequential scripts. They allocate capital, analyze risk, and route payments dynamically based on historical provider trust.
3. **stacks-Native credit rails**: Unlocks capital efficiency on sBTC and USDCx on the Stacks Stacks blockchain using on-chain post-conditions for 100% security bounds.
