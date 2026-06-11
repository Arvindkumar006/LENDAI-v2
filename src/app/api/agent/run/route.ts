import { globalRuntime } from "@/services/agent-runtime";
import { CoordinatorEvent } from "@/lib/agents/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: Request) {
  const url = new URL(req.url);

  // Budget/Memory reset route
  if (url.searchParams.has("reset")) {
    await globalRuntime.resetMemory();
    return new Response(JSON.stringify({ status: "success", message: "Agent memory reset" }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  const prompt = url.searchParams.get("prompt") || "Deploy my production service";
  const encoder = new TextEncoder();

  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") || "http";
  const origin = `${proto}://${host}`;

  // Dynamically configure payment adapter to target this deployment's gateway endpoint
  if (!process.env.DEFAULT_VAULT_URL) {
    process.env.DEFAULT_VAULT_URL = `${origin}/v/demo-vault/`;
  }

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: CoordinatorEvent) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };

      try {
        await globalRuntime.runSession(prompt, (event) => {
          send(event);
        });
        controller.close();
      } catch (err) {
        send({
          type: "AGENT_ERROR",
          timestamp: Date.now(),
          data: { error: (err as Error).message || "Agent execution failed" },
        });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
