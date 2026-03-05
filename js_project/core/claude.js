import Anthropic from '@anthropic-ai/sdk';

export class Claude {
  constructor({ model }) {
    this.client = new Anthropic();
    this.model = model;
  }

  addUserMessage(messages, message) {
    messages.push({
      role: 'user',
      content: typeof message === 'string' ? message : message.content,
    });
  }

  addAssistantMessage(messages, message) {
    messages.push({
      role: 'assistant',
      content: typeof message === 'string' ? message : message.content,
    });
  }

  textFromMessage(message) {
    return message.content
      .filter(block => block.type === 'text')
      .map(block => block.text)
      .join('\n');
  }

  async chat({
    messages,
    system = undefined,
    temperature = 1.0,
    stopSequences = [],
    tools = undefined,
    thinking = false,
    thinkingBudget = 1024,
  }) {
    const params = {
      model: this.model,
      max_tokens: 8000,
      messages,
      temperature,
      stop_sequences: stopSequences,
    };

    if (thinking) {
      params.thinking = { type: 'enabled', budget_tokens: thinkingBudget };
    }

    if (tools) params.tools = tools;
    if (system) params.system = system;

    return await this.client.messages.create(params);
  }
}
