import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { createProvider } from "./providers.ts";

const print = (line: string) => process.stdout.write(`${line}\n`);

const config = loadConfig(process.env);
const providers = new Map(config.providers.map((provider) => [provider.id, createProvider(provider)]));
const app = createApp(config, providers, (entry) => print(JSON.stringify(entry)));

const server = serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 8080), hostname: process.env.HOST ?? "127.0.0.1" }, ({ port }) =>
  print(`Listening on port ${port} with ${config.providers.map((provider) => provider.label).join(", ")}`),
);
// Cloud Run sends SIGTERM before it stops a container.
process.on("SIGTERM", () => server.close());
