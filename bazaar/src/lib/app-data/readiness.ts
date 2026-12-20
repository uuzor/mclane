import { createServerFn } from "@tanstack/react-start";

export type ConnectorReadiness = { ready: boolean };

export const getConnectorReadiness = createServerFn({ method: "POST" }).handler(
  async (): Promise<ConnectorReadiness> => {
    const { withSentry } = await import("@/lib/observability.server.ts");
    return withSentry({ route: "getConnectorReadiness", integration: "connector" }, async () => {
      const { isConnectorTokenReady } = await import("./client.server.ts");
      return { ready: isConnectorTokenReady() };
    });
  },
);
