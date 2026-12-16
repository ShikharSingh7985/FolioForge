import { createServer } from "node:http";
import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";

const config = readConfig();
const server = createServer({
  maxHeaderSize: 16 * 1024,
  headersTimeout: 10000,
  requestTimeout: config.uploadTimeoutMs + 1000,
  connectionsCheckingInterval: 1000,
}, createApp(config));

server.once("error", (error: NodeJS.ErrnoException) => {
  console.error("FolioForge could not start (" + (error.code ?? "server error") + ").");
  process.exitCode = 1;
});
server.listen(config.port, config.host, () => {
  console.log("FolioForge API listening on " + config.host + ":" + config.port);
});
