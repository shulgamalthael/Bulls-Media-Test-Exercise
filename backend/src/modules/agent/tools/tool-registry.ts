import { Injectable } from '@nestjs/common';
import type { AgentTool, ToolDefinition } from './agent-tool';

/** The complete list of things the agent can do. Nothing outside it can be called. */
@Injectable()
export class ToolRegistry {
  private readonly tools = new Map<string, AgentTool>();

  register(tool: AgentTool): void {
    const { name } = tool.definition;
    if (this.tools.has(name)) throw new Error(`Tool ${name} is registered twice`);
    if (tool.definition.riskLevel === 'HIGH' && !tool.findObjection) {
      throw new Error(`HIGH-risk tool ${name} must check the business rules`);
    }
    this.tools.set(name, tool);
  }

  find(name: string): AgentTool | undefined {
    return this.tools.get(name);
  }

  definitions(): ToolDefinition[] {
    return [...this.tools.values()].map(({ definition }) => definition);
  }
}
