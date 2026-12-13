import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createOpenlyMcpServer } from "../lib/mcp-server";

async function main() {
  const server = createOpenlyMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("OpenLY MCP stdio server failed:", err);
  process.exit(1);
});
