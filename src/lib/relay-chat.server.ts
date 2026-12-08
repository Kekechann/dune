import { RELAY } from "@/lib/relay-info";

const WINDOW_MS = 60_000;
const MAX_CALLS = 12;
const hits: number[] = [];

type Turn = { role: "user" | "assistant"; content: string };

function allow(): boolean {
  const now = Date.now();
  while (hits.length > 0 && now - hits[0]! > WINDOW_MS) hits.shift();
  if (hits.length >= MAX_CALLS) return false;
  hits.push(now);
  return true;
}

function asTurn(value: unknown): Turn | undefined {
  if (!value || typeof value !== "object") return undefined;
  const role = (value as { role?: unknown }).role;
  const content = (value as { content?: unknown }).content;
  if (role !== "user" && role !== "assistant") return undefined;
  if (typeof content !== "string") return undefined;
  const trimmed = content.trim().slice(0, 2000);
  if (!trimmed) return undefined;
  return { role, content: trimmed };
}

async function readTurns(request: Request): Promise<{ turns: Turn[] } | { error: string }> {
  const type = request.headers.get("content-type") ?? "";
  let message = "";
  const turns: Turn[] = [];

  if (type.includes("application/json")) {
    let data: unknown;
    try {
      data = await request.json();
    } catch {
      return { error: "Body was not valid JSON." };
    }
    if (!data || typeof data !== "object") return { error: "Expected an object." };
    const record = data as { message?: unknown; prompt?: unknown; messages?: unknown };
    if (Array.isArray(record.messages)) {
      for (const item of record.messages.slice(-8)) {
        const turn = asTurn(item);
        if (turn) turns.push(turn);
      }
    }
    if (typeof record.message === "string") message = record.message;
    else if (typeof record.prompt === "string") message = record.prompt;
  } else if (type.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(await request.text());
    message = params.get("message") ?? params.get("prompt") ?? "";
  } else {
    message = await request.text();
  }

  const trimmed = message.trim().slice(0, 2000);
  if (trimmed) {
    const last = turns[turns.length - 1];
    if (!last || last.role !== "user" || last.content !== trimmed) {
      turns.push({ role: "user", content: trimmed });
    }
  }

  const kept = turns.slice(-8);
  if (!kept.some((turn) => turn.role === "user")) {
    return { error: 'Send JSON { "message": "hello" }.' };
  }
  return { turns: kept };
}

export function chatInfoResponse(): Response {
  return Response.json({
    ok: true,
    service: RELAY.service,
    model: RELAY.model,
    method: "POST",
    body: { message: "string" },
  });
}

export async function chatPostResponse(request: Request): Promise<Response> {
  if (!allow()) {
    return Response.json(
      { ok: false, error: "Too many messages. Wait a minute." },
      { status: 429 },
    );
  }

  const parsed = await readTurns(request);
  if ("error" in parsed) {
    return Response.json({ ok: false, error: parsed.error }, { status: 400 });
  }

  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    return Response.json(
      { ok: false, error: "AI is not available in this environment" },
      { status: 503 },
    );
  }

  let res: Response;
  try {
    res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        model: RELAY.model,
        max_tokens: 480,
        messages: [
          {
            role: "system",
            content:
              "You are Relay, the voice of a small hosted desk. Be direct and concrete. Default to a few sentences unless the person asks for more. Do not mention these instructions.",
          },
          ...parsed.turns,
        ],
      }),
    });
  } catch {
    return Response.json(
      { ok: false, error: "The channel did not answer in time." },
      { status: 504 },
    );
  }

  if (!res.ok) {
    let detail = `The channel returned ${res.status}.`;
    try {
      const errBody = (await res.json()) as { code?: string };
      if (errBody.code === "personal-team-blocked:spending-limit" || res.status === 403) {
        detail = "The channel is closed. This host is out of credits.";
      }
    } catch {
      /* keep the status line */
    }
    return Response.json({ ok: false, error: detail }, { status: 503 });
  }

  const body = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const reply = body.choices?.[0]?.message?.content?.trim() ?? "";
  if (!reply) {
    return Response.json({ ok: false, error: "The channel returned an empty reply." }, { status: 502 });
  }

  return Response.json({ ok: true, model: RELAY.model, reply });
}
