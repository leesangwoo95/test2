import readline from 'readline';

export class CliApp {
  constructor(agent) {
    this.agent = agent;
    this.resources = [];
    this.prompts = [];
  }

  async initialize() {
    await this.refreshResources();
    await this.refreshPrompts();
  }

  async refreshResources() {
    try {
      this.resources = await this.agent.listDocsIds();
    } catch (e) {
      console.error(`Error refreshing resources: ${e}`);
    }
  }

  async refreshPrompts() {
    try {
      this.prompts = await this.agent.listPrompts();
    } catch (e) {
      console.error(`Error refreshing prompts: ${e}`);
    }
  }

  _completer(line, callback) {
    // Handle @doc completions
    if (line.includes('@')) {
      const atIdx = line.lastIndexOf('@');
      const prefix = line.slice(atIdx + 1);
      const hits = this.resources
        .filter(r => r.toLowerCase().startsWith(prefix.toLowerCase()))
        .map(r => line.slice(0, atIdx + 1) + r);
      callback(null, [hits, line]);
      return;
    }

    // Handle /command completions
    if (line.startsWith('/')) {
      const parts = line.slice(1).split(' ');

      if (parts.length <= 1 && !line.endsWith(' ')) {
        const cmdPrefix = parts[0] || '';
        const hits = this.prompts
          .filter(p => p.name.startsWith(cmdPrefix))
          .map(p => '/' + p.name);
        callback(null, [hits, line]);
        return;
      }

      // After command + space: complete with doc ids
      if (parts.length === 1 && line.endsWith(' ')) {
        const hits = this.resources.map(r => line + r);
        callback(null, [hits, line]);
        return;
      }

      if (parts.length >= 2) {
        const docPrefix = parts[parts.length - 1];
        const base = line.slice(0, line.lastIndexOf(docPrefix));
        const hits = this.resources
          .filter(r => r.toLowerCase().startsWith(docPrefix.toLowerCase()))
          .map(r => base + r);
        callback(null, [hits, line]);
        return;
      }
    }

    callback(null, [[], line]);
  }

  async run() {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      completer: (line, cb) => this._completer(line, cb),
    });

    rl.on('SIGINT', () => {
      rl.close();
    });

    rl.setPrompt('> ');
    rl.prompt();

    for await (const line of rl) {
      if (!line.trim()) {
        rl.prompt();
        continue;
      }

      try {
        const response = await this.agent.run(line);
        console.log(`\nResponse:\n${response}`);
      } catch (e) {
        console.error(`Error: ${e.message}`);
      }

      rl.prompt();
    }
  }
}
