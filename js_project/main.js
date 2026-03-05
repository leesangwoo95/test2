import 'dotenv/config';
import { MCPClient } from './mcp_client.js';
import { Claude } from './core/claude.js';
import { CliChat } from './core/cli_chat.js';
import { CliApp } from './core/cli.js';

const claudeModel = process.env.CLAUDE_MODEL || '';
const anthropicApiKey = process.env.ANTHROPIC_API_KEY || '';

if (!claudeModel) {
  throw new Error('Error: CLAUDE_MODEL cannot be empty. Update .env');
}
if (!anthropicApiKey) {
  throw new Error('Error: ANTHROPIC_API_KEY cannot be empty. Update .env');
}

async function main() {
  const claudeService = new Claude({ model: claudeModel });

  const serverScripts = process.argv.slice(2);
  const clients = {};

  const docClient = new MCPClient({ command: 'node', args: ['mcp_server.js'] });
  await docClient.connect();
  clients['doc_client'] = docClient;

  for (let i = 0; i < serverScripts.length; i++) {
    const serverScript = serverScripts[i];
    const clientId = `client_${i}_${serverScript}`;
    const client = new MCPClient({ command: 'node', args: [serverScript] });
    await client.connect();
    clients[clientId] = client;
  }

  try {
    const chat = new CliChat({ docClient, clients, claudeService });
    const cli = new CliApp(chat);
    await cli.initialize();
    await cli.run();
  } finally {
    for (const client of Object.values(clients)) {
      await client.cleanup();
    }
  }
}

main().catch(console.error);
