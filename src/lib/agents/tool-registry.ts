export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required: string[];
  };
  execute: (args: Record<string, any>) => Promise<Record<string, any>>;
}

export class ToolRegistry {
  private tools: Map<string, ToolDefinition> = new Map();

  register(tool: ToolDefinition): void {
    this.tools.set(tool.name, tool);
  }

  getTool(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  getDefinitions(): Omit<ToolDefinition, "execute">[] {
    return Array.from(this.tools.values()).map(({ name, description, parameters }) => ({
      name,
      description,
      parameters,
    }));
  }

  async executeTool(name: string, args: Record<string, any>): Promise<Record<string, any>> {
    const tool = this.getTool(name);
    if (!tool) {
      throw new Error(`Tool "${name}" not found in registry.`);
    }
    return tool.execute(args);
  }
}

// Global registry instance
export const globalRegistry = new ToolRegistry();
