/** Tool name -> icon mapping for speech bubbles */
export const TOOL_ICONS: Record<string, string> = {
  Read: '📖',
  Write: '✏️',
  Edit: '🔧',
  Patch: '🔧',
  Bash: '💻',
  Glob: '🔍',
  Grep: '🔎',
  WebSearch: '🌐',
  WebFetch: '🌐',
  Agent: '🤖',
  TeamCreate: '👥',
  SendMessage: '💬',
  TaskCreate: '📋',
  TaskUpdate: '✅',
  TodoRead: '📋',
  TodoWrite: '✅',
  AskUserQuestion: '❓',
  EnterPlanMode: '📝',
  ExitPlanMode: '📝',
};

const TOOL_NAME_MAP: Record<string, string> = {
  // Canonical (already normalized)
  read: 'Read',
  write: 'Write',
  edit: 'Edit',
  patch: 'Patch',
  glob: 'Glob',
  bash: 'Bash',
  grep: 'Grep',
  websearch: 'WebSearch',
  webfetch: 'WebFetch',
  todoread: 'TodoRead',
  todowrite: 'TodoWrite',
  taskcreate: 'TaskCreate',
  taskupdate: 'TaskUpdate',
  sendmessage: 'SendMessage',
  askuserquestion: 'AskUserQuestion',
  enterplanmode: 'EnterPlanMode',
  exitplanmode: 'ExitPlanMode',
  agent: 'Agent',
  teamcreate: 'TeamCreate',

  // OpenCode parser normalized names
  terminal: 'Bash',
  files: 'Read',
  web: 'WebFetch',
  thinking: 'EnterPlanMode',
  messaging: 'SendMessage',
  task: 'TaskUpdate',
  spawn: 'Agent',

  // Codex-style names
  shellcommand: 'Bash',
  execcommand: 'Bash',
  readfile: 'Read',
  applypatch: 'Patch',
  listdir: 'Bash',
  grepfiles: 'Grep',
  websearchtool: 'WebSearch',
  websearchquery: 'WebSearch',
  websearchsnake: 'WebSearch',
  webfetchsnake: 'WebFetch',
  jsrepl: 'Bash',
  jsreplreset: 'Bash',
  spawnagent: 'Agent',
  sendinput: 'Agent',
  wait: 'Agent',
  waitagent: 'Agent',
  closeagent: 'Agent',
  resumeagent: 'Agent',
  requestuserinput: 'AskUserQuestion',
  requestpermissions: 'AskUserQuestion',
  updateplan: 'TodoWrite',
  viewimage: 'Read',
  writestdin: 'Bash',
  searchapps: 'WebSearch',
};

function normalizeToolLookupKey(name: string): string {
  return name
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()
    .replace(/_/g, '');
}

function fallbackPascalCase(name: string): string {
  const chunks = name
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean);

  if (chunks.length === 0) return 'Tool';

  return chunks
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1).toLowerCase())
    .join('');
}

/** Normalize a tool name to canonical PascalCase label */
export function normalizeToolName(name: string): string {
  const raw = name.trim();
  if (!raw) return 'Tool';
  if (raw.startsWith('mcp__')) return 'WebFetch';

  const key = normalizeToolLookupKey(raw);
  return TOOL_NAME_MAP[key] ?? fallbackPascalCase(raw);
}

/** Friendly display label from canonical tool name */
export function displayToolName(canonicalToolName: string): string {
  if (canonicalToolName === 'WebSearch') return 'Web Search';
  if (canonicalToolName === 'WebFetch') return 'Web';
  if (canonicalToolName === 'SendMessage') return 'Message';
  if (canonicalToolName === 'AskUserQuestion') return 'Permission';
  if (canonicalToolName === 'EnterPlanMode' || canonicalToolName === 'ExitPlanMode') return 'Thinking';
  if (canonicalToolName === 'TodoWrite') return 'Todo';
  if (canonicalToolName === 'TodoRead') return 'Todo';
  if (canonicalToolName === 'TaskCreate' || canonicalToolName === 'TaskUpdate') return 'Task';

  const chunks = canonicalToolName.split(/(?=[A-Z])/).filter(Boolean);
  return chunks.length > 0 ? chunks.join(' ') : canonicalToolName;
}

export function toolIconFor(toolName: string): string {
  return TOOL_ICONS[toolName] ?? '⚙️';
}
