import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

export class MCPClient {
  constructor({ command, args, env = undefined }) {
    this._command = command;
    this._args = args;
    this._env = env;
    this._client = null;
    this._transport = null;
  }

  async connect() {
    this._transport = new StdioClientTransport({
      command: this._command,
      args: this._args,
      env: this._env,
    });
    this._client = new Client({ name: 'mcp-client', version: '1.0.0' });
    await this._client.connect(this._transport);
  }

  _session() {
    if (!this._client) {
      throw new Error('Client not initialized. Call connect() first.');
    }
    return this._client;
  }

  async listTools() {
    const result = await this._session().listTools();
    return result.tools;
  }

  async callTool(toolName, toolInput) {
    return await this._session().callTool({ name: toolName, arguments: toolInput });
  }

  async listPrompts() {
    const result = await this._session().listPrompts();
    return result.prompts;
  }

  async getPrompt(promptName, args) {
    const result = await this._session().getPrompt({ name: promptName, arguments: args });
    return result.messages;
  }

  async readResource(uri) {
    const result = await this._session().readResource({ uri });
    const resource = result.contents[0];
    if (resource.mimeType === 'application/json') {
      return JSON.parse(resource.text);
    }
    return resource.text;
  }

  async cleanup() {
    if (this._transport) {
      await this._transport.close();
    }
    this._client = null;
    this._transport = null;
  }
}
