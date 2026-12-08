import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      GET: async () => {
        const { chatInfoResponse } = await import("@/lib/relay-chat.server");
        return chatInfoResponse();
      },
      POST: async ({ request }) => {
        const { chatPostResponse } = await import("@/lib/relay-chat.server");
        return chatPostResponse(request);
      },
    },
  },
});
