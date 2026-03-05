export class ToolManager {
  static async getAllTools(clients) {
    const tools = [];
    for (const client of Object.values(clients)) {
      const toolModels = await client.listTools();
      for (const t of toolModels) {
        tools.push({
          name: t.name,
          description: t.description,
          input_schema: t.inputSchema,
        });
      }
    }
    return tools;
  }

  static async _findClientWithTool(clients, toolName) {
    for (const client of clients) {
      const tools = await client.listTools();
      if (tools.some(t => t.name === toolName)) return client;
    }
    return null;
  }

  static _buildToolResultPart(toolUseId, text, status) {
    return {
      tool_use_id: toolUseId,
      type: 'tool_result',
      content: text,
      is_error: status === 'error',
    };
  }

  static async executeToolRequests(clients, message) {
    const toolRequests = message.content.filter(b => b.type === 'tool_use');
    const toolResultBlocks = [];

    for (const toolRequest of toolRequests) {
      const { id: toolUseId, name: toolName, input: toolInput } = toolRequest;

      const client = await ToolManager._findClientWithTool(
        Object.values(clients),
        toolName
      );

      if (!client) {
        toolResultBlocks.push(
          ToolManager._buildToolResultPart(toolUseId, 'Could not find that tool', 'error')
        );
        continue;
      }

      let toolOutput = null;
      try {
        toolOutput = await client.callTool(toolName, toolInput);
        const items = toolOutput?.content || [];
        const contentList = items.filter(i => i.type === 'text').map(i => i.text);
        toolResultBlocks.push(
          ToolManager._buildToolResultPart(
            toolUseId,
            JSON.stringify(contentList),
            toolOutput?.isError ? 'error' : 'success'
          )
        );
      } catch (e) {
        const errorMessage = `Error executing tool '${toolName}': ${e}`;
        console.error(errorMessage);
        toolResultBlocks.push(
          ToolManager._buildToolResultPart(
            toolUseId,
            JSON.stringify({ error: errorMessage }),
            toolOutput?.isError ? 'error' : 'success'
          )
        );
      }
    }

    return toolResultBlocks;
  }
}
