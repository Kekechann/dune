export const RELAY = {
  name: "Relay",
  service: "relay",
  model: "grok-4.5",
} as const;

export const RELAY_ENDPOINTS = [
  { method: "GET", path: "/", note: "this desk" },
  { method: "GET", path: "/api/health", note: "lamp" },
  { method: "POST", path: "/api/chat", note: "channel" },
] as const;

export function homePayload() {
  return {
    ok: true as const,
    service: RELAY.service,
    name: RELAY.name,
    status: "up",
    endpoints: {
      home: "/",
      health: "/api/health",
      chat: "/api/chat",
    },
  };
}
