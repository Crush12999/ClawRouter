/**
 * OpenClaw Plugin Types (locally defined)
 *
 * OpenClaw's plugin SDK uses duck typing. These types cover only the
 * DeepSeek direct router integration surface used by this package.
 */

export type ModelApi =
  | "openai-completions"
  | "openai-responses"
  | "anthropic-messages"
  | "google-generative-ai"
  | "github-copilot"
  | "bedrock-converse-stream";

export type ModelDefinitionConfig = {
  id: string;
  name: string;
  api?: ModelApi;
  reasoning: boolean;
  input: Array<"text" | "image">;
  cost: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
  };
  contextWindow: number;
  maxTokens: number;
  headers?: Record<string, string>;
};

export type ModelProviderConfig = {
  baseUrl: string;
  apiKey?: string;
  api?: ModelApi;
  headers?: Record<string, string>;
  authHeader?: boolean;
  models: ModelDefinitionConfig[];
};

export type OpenClawConfig = Record<string, unknown> & {
  models?: { providers?: Record<string, ModelProviderConfig> };
  agents?: Record<string, unknown>;
};

export type ProviderAuthResult = {
  profiles: Array<{ profileId: string; credential: Record<string, never> }>;
  configPatch?: Record<string, unknown>;
  defaultModel?: string;
  notes?: string[];
};

export type ProviderAuthContext = {
  config: Record<string, unknown>;
  agentDir?: string;
  workspaceDir?: string;
  prompter?: unknown;
  runtime: { log: (message: string) => void };
  isRemote: boolean;
  openUrl: (url: string) => Promise<void>;
};

export type ProviderAuthMethod = {
  id: string;
  label: string;
  hint?: string;
  kind: "custom";
  run: (ctx: ProviderAuthContext) => Promise<ProviderAuthResult>;
};

export type ProviderPlugin = {
  id: string;
  label: string;
  docsPath?: string;
  aliases?: string[];
  envVars?: string[];
  models?: ModelProviderConfig;
  auth: ProviderAuthMethod[];
};

export type PluginLogger = {
  debug?: (message: string) => void;
  info: (message: string) => void;
  warn: (message: string) => void;
  error: (message: string) => void;
};

export type OpenClawPluginService = {
  id: string;
  start: () => void | Promise<void>;
  stop?: () => void | Promise<void>;
};

export type OpenClawPluginApi = {
  id: string;
  name: string;
  version?: string;
  description?: string;
  source: string;
  config: OpenClawConfig;
  pluginConfig?: Record<string, unknown>;
  logger: PluginLogger;
  registerProvider: (provider: ProviderPlugin) => void;
  registerService: (service: OpenClawPluginService) => void;
  resolvePath?: (input: string) => string;
  on?: (hookName: string, handler: unknown, opts?: unknown) => void;
};

export type OpenClawPluginDefinition = {
  id?: string;
  name?: string;
  description?: string;
  version?: string;
  register?: (api: OpenClawPluginApi) => void | Promise<void>;
  activate?: (api: OpenClawPluginApi) => void | Promise<void>;
  deactivate?: (api: OpenClawPluginApi) => void | Promise<void>;
  reload?: {
    noopPrefixes?: string[];
  };
};
