import { ToolManager } from './tools.js';

export class Chat {
  constructor({ claudeService, clients }) {
    this.claudeService = claudeService;
    this.clients = clients;
    this.messages = [];
  }

  async _processQuery(query) {
    this.messages.push({ role: 'user', content: query });
  }

  async run(query) {
    let finalTextResponse = '';

    await this._processQuery(query);

    while (true) {
      const response = await this.claudeService.chat({
        messages: this.messages,
        tools: await ToolManager.getAllTools(this.clients),
      });

      this.claudeService.addAssistantMessage(this.messages, response);

      if (response.stop_reason === 'tool_use') {
        process.stdout.write(this.claudeService.textFromMessage(response));
        const toolResultParts = await ToolManager.executeToolRequests(this.clients, response);
        this.claudeService.addUserMessage(this.messages, toolResultParts);
      } else {
        finalTextResponse = this.claudeService.textFromMessage(response);
        break;
      }
    }

    return finalTextResponse;
  }
}
