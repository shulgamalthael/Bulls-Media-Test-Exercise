import type { ToolArguments, ToolDefinition } from './agent-tool';

export type Validation = { ok: true; value: ToolArguments } | { ok: false; error: string };

/** Accepts only declared string arguments that match their pattern. */
export function validateArguments(
  { parameters }: Pick<ToolDefinition, 'parameters'>,
  args: Record<string, unknown>,
): Validation {
  const value: Record<string, string> = {};
  for (const [name, item] of Object.entries(args)) {
    // Models often send null for an optional argument.
    if (item === null || item === undefined) continue;
    const parameter = Object.hasOwn(parameters, name) ? parameters[name] : undefined;
    if (!parameter) return { ok: false, error: `Unknown argument: ${name.slice(0, 40)}` };
    if (typeof item !== 'string' || !parameter.pattern.test(item)) {
      return { ok: false, error: `Invalid value for ${name}` };
    }
    value[name] = item;
  }
  const missing = Object.keys(parameters).find(
    (name) => parameters[name]?.required && value[name] === undefined,
  );
  return missing === undefined
    ? { ok: true, value }
    : { ok: false, error: `Missing argument: ${missing}` };
}
