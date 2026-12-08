import { createFileRoute } from "@tanstack/react-router";
import { RelayDesk } from "@/components/relay-desk";
import { homePayload } from "@/lib/relay-info";

export const Route = createFileRoute("/")({
  server: {
    handlers: {
      GET: async ({ request, next }) => {
        const accept = request.headers.get("accept") ?? "";
        const ua = request.headers.get("user-agent") ?? "";
        const wantsJson =
          (accept.includes("application/json") || /\bcurl\//i.test(ua)) &&
          !accept.includes("text/html");
        if (wantsJson) return Response.json(homePayload());
        return next();
      },
    },
  },
  component: Home,
});

function Home() {
  return <RelayDesk />;
}
