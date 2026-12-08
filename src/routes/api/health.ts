import { createFileRoute } from "@tanstack/react-router";
import { RELAY } from "@/lib/relay-info";

const started = Date.now();

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        return Response.json({
          ok: true,
          status: "ok",
          service: RELAY.service,
          time: new Date().toISOString(),
          uptimeSec: Math.round((Date.now() - started) / 1000),
        });
      },
    },
  },
});
