import type { OpenCodeMessageData, ParsedActivity } from '../../types.js';

interface ToolState {
  status: 'pending' | 'running' | 'completed' | 'error';
  input?: Record<string, unknown> | string;
  title?: string;
}

interface ToolPart {
  type: 'tool';
  callID?: string;
  tool: string;
  state: ToolState;
}

interface TextPart {
  type: 'text';
  text: string;
  synthetic?: boolean;
}

interface ReasoningPart {
  type: 'reasoning';
  text: string;
}

type Part = ToolPart | TextPart | ReasoningPart | { type: string; [key: string]: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeToolName(raw: unknown): string {
  if (typeof raw !== 'string') return 'unknown';

  const value = raw.trim().toLowerCase().replace(/\s+/g, '_');
  if (!value) return 'unknown';

  if (/^(bash|shell|terminal|run|exec)/.test(value)) return 'terminal';
  if (/^(read_file|write_file|edit|glob|grep|files?)/.test(value)) return 'files';
  if (/^(web|browser|fetch|search|browser_search)/.test(value)) return 'web';
  if (/^(task|todo|plan)/.test(value)) return 'task';
  if (/^(think|thinking)/.test(value)) return 'thinking';

  return value;
}

function normalizeToolInput(input: unknown): Record<string, unknown> | string | undefined {
  if (input === undefined || input === null) return undefined;
  if (typeof input === 'string') return input;
  if (!isRecord(input)) {
    return { value: input };
  }

  try {
    return JSON.parse(JSON.stringify(input)) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

export class OpenCodeParser {
  parsePart(partData: unknown, messageData?: OpenCodeMessageData): ParsedActivity | null {
    if (!isRecord(partData) || typeof partData.type !== 'string') return null;

    if (partData.type === 'tool') {
      const toolState = isRecord(partData.state) ? partData.state : undefined;
      const status = typeof toolState?.status === 'string' ? toolState.status : 'running';
      if (status === 'pending') return null;

      const toolInput = toolState?.input ?? partData.input ?? partData.args ?? partData.payload ?? {};

      return {
        type: 'tool_use',
        toolName: normalizeToolName(partData.tool),
        toolInput: normalizeToolInput(toolInput),
        agentName: messageData?.agent,
        model: messageData?.modelID,
      };
    }

    if (partData.type === 'text') {
      if (Boolean(partData.synthetic)) return null;

      const trimmed = typeof partData.text === 'string' ? partData.text.trim() : '';
      if (trimmed.length === 0 || trimmed.length >= 200) return null;

      return {
        type: 'text',
        text: trimmed,
        agentName: messageData?.agent,
        model: messageData?.modelID,
      };
    }

    if (partData.type === 'reasoning') {
      const trimmed = typeof partData.text === 'string' ? partData.text.trim() : '';
      if (trimmed.length === 0) return null;

      return {
        type: 'tool_use',
        toolName: 'thinking',
        toolInput: trimmed.length > 0 ? { thought: trimmed.slice(0, 120) } : undefined,
        agentName: messageData?.agent,
        model: messageData?.modelID,
      };
    }

    return null;
  }

  parseTokenUsage(messageData: OpenCodeMessageData): ParsedActivity | null {
    if (messageData.role !== 'assistant') return null;

    const tokens = messageData.tokens;
    const hasTokenValues =
      tokens?.input !== undefined ||
      tokens?.output !== undefined ||
      tokens?.cache?.read !== undefined ||
      tokens?.cache?.write !== undefined;
    if (!hasTokenValues) return null;

    return {
      type: 'token_usage',
      inputTokens: tokens.input,
      outputTokens: tokens.output,
      cacheReadTokens: tokens.cache?.read,
      cacheCreationTokens: tokens.cache?.write,
      agentName: messageData.agent,
      model: messageData.modelID,
    };
  }
}
