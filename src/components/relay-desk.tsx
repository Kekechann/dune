import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { RELAY, RELAY_ENDPOINTS } from "@/lib/relay-info";
import { apiPath } from "@/lib/api-path";

type Health = {
  ok: boolean;
  status: string;
  time: string;
  uptimeSec: number;
};

type Turn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  error?: boolean;
};

const STORAGE_KEY = "relay.thread.v1";

function loadTurns(): Turn[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Turn => {
        if (!item || typeof item !== "object") return false;
        const turn = item as Turn;
        return (
          (turn.role === "user" || turn.role === "assistant") &&
          typeof turn.content === "string" &&
          typeof turn.id === "string"
        );
      })
      .slice(-40);
  } catch {
    return [];
  }
}

function formatClock(iso: string | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function RelayDesk() {
  const fieldId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [healthState, setHealthState] = useState<"checking" | "live" | "down">("checking");
  const skipSave = useRef(true);

  useEffect(() => {
    setTurns(loadTurns());
  }, []);

  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(turns));
  }, [turns]);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [turns, sending]);

  async function refreshHealth() {
    try {
      const res = await fetch(apiPath("/api/health"), { headers: { accept: "application/json" } });
      if (!res.ok) throw new Error("down");
      const body = (await res.json()) as Health;
      setHealth(body);
      setHealthState(body.ok ? "live" : "down");
    } catch {
      setHealthState("down");
    }
  }

  useEffect(() => {
    void refreshHealth();
    const timer = window.setInterval(() => void refreshHealth(), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  function clearDesk() {
    setTurns([]);
    localStorage.removeItem(STORAGE_KEY);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    const userTurn: Turn = { id: crypto.randomUUID(), role: "user", content: text };
    const history = [...turns.filter((turn) => !turn.error), userTurn].slice(-8);
    setTurns((current) => [...current, userTurn]);
    setDraft("");
    setSending(true);

    try {
      const res = await fetch(apiPath("/api/chat"), {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          messages: history.map((turn) => ({ role: turn.role, content: turn.content })),
        }),
      });
      const body = (await res.json()) as { ok?: boolean; reply?: string; error?: string };
      const reply = body.ok && body.reply ? body.reply : (body.error ?? "The channel did not answer.");
      setTurns((current) => [
        ...(current ?? []),
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: reply,
          error: !body.ok,
        },
      ]);
    } catch {
      setTurns((current) => [
        ...(current ?? []),
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "The desk could not reach the channel.",
          error: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  const lampClass =
    healthState === "live" ? "bg-lamp lamp-live" : healthState === "down" ? "bg-muted" : "bg-line";

  return (
    <div className="flex h-dvh flex-col bg-paper text-ink">
      <header className="bg-rail text-rail-fg">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3">
          <span className={`size-2.5 shrink-0 rounded-full ${lampClass}`} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-display text-2xl leading-none font-semibold tracking-tight">{RELAY.name}</p>
            <p className="mt-1 text-sm text-rail-fg/70">Hosted desk</p>
          </div>
          <button
            type="button"
            onClick={() => void refreshHealth()}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-chip px-3 text-sm text-rail-fg"
          >
            <span className="capitalize">{healthState === "checking" ? "Checking" : healthState}</span>
            <span className="tabular-nums text-rail-fg/60">{formatClock(health?.time)}</span>
          </button>
        </div>
        <ul className="mx-auto flex w-full max-w-3xl gap-2 overflow-x-auto px-4 pb-3">
          {RELAY_ENDPOINTS.map((endpoint) => (
            <li
              key={endpoint.path}
              className="flex shrink-0 items-baseline gap-2 rounded-full bg-chip px-3 py-2 text-sm"
            >
              <span className="text-lamp">{endpoint.method}</span>
              <span>{endpoint.path}</span>
              <span className="text-rail-fg/55">{endpoint.note}</span>
            </li>
          ))}
        </ul>
      </header>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-6">
          {turns.length === 0 ? (
            <div className="pt-16">
              <h1 className="max-w-md font-display text-4xl leading-tight font-semibold text-balance sm:text-5xl">
                The desk is open.
              </h1>
              <p className="mt-3 max-w-sm text-pretty text-muted">
                One channel on this host. The lamp is health. Write when you want an answer.
              </p>
            </div>
          ) : (
            <ol className="flex flex-1 flex-col justify-end gap-3" aria-live="polite">
              {turns.map((turn) => (
                <li
                  key={turn.id}
                  className={
                    turn.role === "user" ? "flex justify-end" : "flex justify-start"
                  }
                >
                  <p
                    className={
                      turn.role === "user"
                        ? "max-w-sm rounded-2xl bg-user px-4 py-3 text-pretty text-rail-fg shadow-lift"
                        : turn.error
                          ? "max-w-sm rounded-2xl bg-card px-4 py-3 text-pretty text-lamp shadow-lift"
                          : "max-w-sm rounded-2xl bg-card px-4 py-3 text-pretty text-ink shadow-lift"
                    }
                  >
                    {turn.content}
                  </p>
                </li>
              ))}
              {sending ? (
                <li className="text-sm text-muted" aria-hidden="true">
                  Listening…
                </li>
              ) : null}
            </ol>
          )}
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="composer-pad border-t border-line bg-card px-4 pt-3"
      >
        <div className="mx-auto flex w-full max-w-3xl items-end gap-2">
          <label htmlFor={fieldId} className="sr-only">
            Message
          </label>
          <textarea
            id={fieldId}
            rows={2}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Write to the desk"
            className="min-h-11 flex-1 resize-none rounded-2xl border border-line bg-paper px-4 py-3 text-base text-ink outline-none placeholder:text-muted focus-visible:border-ink"
          />
          <button
            type="submit"
            disabled={sending || draft.trim().length === 0}
            className="h-11 shrink-0 rounded-2xl bg-ink px-4 text-sm font-medium text-paper disabled:opacity-40"
          >
            Send
          </button>
        </div>
        <div className="mx-auto mt-2 flex w-full max-w-3xl items-center justify-between text-sm text-muted">
          <span>POST /api/chat</span>
          {turns.length > 0 ? (
            <button type="button" onClick={clearDesk} className="h-11 px-2">
              Clear
            </button>
          ) : (
            <span className="h-11" />
          )}
        </div>
      </form>
    </div>
  );
}
