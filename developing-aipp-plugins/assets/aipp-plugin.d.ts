/// <reference types="react" />
// AIPP 插件宿主 API 类型声明（对应 AIPP 1.6.6）。
// 全局脚本声明：插件源码不使用 import/export，直接引用这里的类型。
// 放在插件项目根目录，并列在 tsconfig.json 的 files 第一项。

/* ------------------------------------------------------------------ */
/* 通用数据结构                                                         */
/* ------------------------------------------------------------------ */

interface AippAssistantItem {
  id: number;
  name: string;
  assistant_type: number;
}

interface AippModelItem {
  id: number;
  name: string;
  /** 模型代码。runModelText 的 modelId = `${code}%%${llm_provider_id}` */
  code: string;
  llm_provider_id: number;
}

interface AippRunTextResult {
  content: string;
  model: string;
  usage?: { prompt_tokens?: number | null; completion_tokens?: number | null; total_tokens?: number | null } | null;
}

interface AippSqlQueryResult {
  columns: string[];
  rows: unknown[][];
  rowCount: number;
  truncated: boolean;
}

interface AippSqlExecuteResult {
  rowsAffected: number;
  lastInsertRowid: number;
}

interface AippDatabaseSchema {
  database: string;
  tables: Array<{
    name: string;
    objectType: string;
    sql?: string | null;
    columns: Array<{ name: string; dataType: string; notNull: boolean; defaultValue?: string | null; primaryKey: boolean }>;
  }>;
}

interface AippMessage {
  id: number;
  conversation_id: number;
  /** user | response | reasoning | system | error | tool_result | assistant 等 */
  message_type: string;
  content: string;
  llm_model_id?: number | null;
  llm_model_name?: string | null;
  created_time: string;
  token_count: number;
  input_token_count?: number | null;
  output_token_count?: number | null;
  tool_calls_json?: string | null;
  metadata_json?: string | null;
}

interface AippConversationWithMessages {
  conversation: {
    id: number;
    name: string;
    assistant_id: number | null;
    assistant_name: string;
    created_time: string;
  };
  messages: AippMessage[];
}

interface AippAssistantDetail {
  assistant: { id: number; name: string; description: string | null; assistant_type: number | null; is_addition: boolean; created_time: string };
  prompts: Array<{ id: number; assistant_id: number; prompt: string; created_time?: string | null }>;
  model: Array<{ id: number; assistant_id: number; provider_id: number; model_code: string; alias: string }>;
  model_configs: Array<{ id: number; assistant_id: number; assistant_model_id: number; name: string; value: string | null; value_type: string }>;
  prompt_params: Array<{ id: number; assistant_id: number; assistant_prompt_id: number; param_name: string; param_type: string | null; param_value: string | null }>;
  mcp_configs: Array<{ id: number; assistant_id: number; mcp_server_id: number; is_enabled: boolean }>;
  mcp_tool_configs: Array<{ id: number; assistant_id: number; mcp_tool_id: number; is_enabled: boolean; is_auto_run: boolean }>;
}

/* ------------------------------------------------------------------ */
/* Hook                                                                 */
/* ------------------------------------------------------------------ */

type AippHookAction = "continue" | "replace" | "patch" | "block" | "approvalRequired";

interface AippHookResult {
  /** 默认 continue。approvalRequired 目前没有审批界面，效果等同 block。 */
  action?: AippHookAction;
  /** replace：完整的新上下文 */
  context?: unknown;
  /** patch：JSON merge patch，值为 null 表示删除该键 */
  patch?: unknown;
  /** block / approvalRequired 时作为错误信息 */
  message?: string | null;
  metadata?: unknown;
}

type AippHookHandler = (context: any) => AippHookResult | void | Promise<AippHookResult | void>;

/* ------------------------------------------------------------------ */
/* 主题 / Markdown / MCP 工具调用组件                                    */
/* ------------------------------------------------------------------ */

interface AippThemeDefinition {
  /** 规范化为小写、连字符；不能与其他插件的主题重名 */
  id: string;
  label: string;
  /** 默认 light */
  mode?: "light" | "dark" | "both";
  /** CSS 变量，键可带或不带 `--` */
  variables: Record<string, string>;
  description?: string;
  /** 全局 CSS，`:scope` 会替换为主题根选择器 */
  extraCss?: string;
  /** 按窗口 label 的 CSS，`:scope` 替换为 `<主题根>.aipp-window-<label>` */
  windowCss?: Record<string, string>;
}

interface AippDisplayConfig {
  theme: string;
  color_mode: string;
  user_message_markdown_render: string;
  code_theme_light: string;
  code_theme_dark: string;
}

interface AippMarkdownTagRegistration {
  /** 规范化为小写 */
  tagName: string;
  /** 属性白名单；未列出的属性会被消毒器去掉 */
  attributes?: string[];
  render: (props: {
    node?: unknown;
    children?: React.ReactNode;
    attributes: Record<string, string>;
    props: Record<string, unknown>;
  }) => React.ReactNode;
}

type AippMcpToolCallStatus = "pending" | "executing" | "success" | "failed" | "unknown";

interface AippMcpToolCall {
  id?: number;
  call_id: number;
  conversation_id: number;
  message_id?: number;
  status: AippMcpToolCallStatus;
  llm_call_id?: string;
  server_name?: string;
  tool_name?: string;
  parameters?: string;
  result?: string;
  error?: string;
  started_time?: Date;
  finished_time?: Date;
}

interface AippMcpToolComponentProps {
  serverName?: string;
  toolName?: string;
  parameters?: string;
  llmCallId?: string;
  status?: AippMcpToolCallStatus;
  error?: string;
  conversationId?: number;
  messageId?: number;
  callId?: number;
  /** 稳定入口：当前工具调用的完整记录 */
  currentToolCall?: AippMcpToolCall;
  mcpToolCallStates?: Map<number, AippMcpToolCall>;
  shiningMcpCallId?: number | null;
  isLastCall?: boolean;
  isStreaming?: boolean;
  isLastMessage?: boolean;
  streamingPreviewState?: unknown;
}

interface AippMcpToolComponentRegistration {
  /** 规范化为小写；不能与其他插件重名 */
  id: string;
  label: string;
  description?: string | null;
  /** 空数组 = 匹配所有调用；每项的 serverName/toolName 留空表示不限 */
  match?: Array<{ serverName?: string; toolName?: string }>;
  /** 自动匹配时数值大者优先，默认 0 */
  priority?: number;
  render: (props: AippMcpToolComponentProps) => React.ReactNode;
  shouldRender?: (props: AippMcpToolComponentProps) => boolean;
}

/* ------------------------------------------------------------------ */
/* 图片生成                                                             */
/* ------------------------------------------------------------------ */

interface AippHttpRequestSpec {
  method: string;
  url: string;
  headers?: Record<string, string>;
  query?: Record<string, string>;
  body?: unknown;
}

interface AippImageTaskRequest {
  create: AippHttpRequestSpec;
  poll: {
    request: AippHttpRequestSpec;
    /** JSON Pointer，例如 /data/taskId */
    taskIdPath: string;
    statusPath: string;
    successValues?: string[];
    failureValues?: string[];
    resultPath: string;
    resultUrlsPath?: string;
    parseJsonString?: boolean;
    intervalMs?: number;
    timeoutMs?: number;
  };
  conversationId: number;
  messageId: number;
}

interface AippComfyUiGenerateRequest {
  baseUrl: string;
  workflow: unknown;
  prompt: string;
  promptNodeId?: string;
  promptInputName?: string;
  conversationId: number;
  messageId: number;
}

/* ------------------------------------------------------------------ */
/* UI 组件（宿主 shadcn/ui）                                            */
/* ------------------------------------------------------------------ */

type AippComponent<P = Record<string, unknown>> = React.ComponentType<P & { className?: string; children?: React.ReactNode }>;

interface AippUiKit {
  Alert: AippComponent<{ variant?: "default" | "destructive" }>;
  AlertTitle: AippComponent;
  AlertDescription: AippComponent;
  Badge: AippComponent<{ variant?: "default" | "secondary" | "destructive" | "outline" }>;
  Button: React.ComponentType<React.ComponentProps<"button"> & {
    variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
    size?: "default" | "sm" | "lg" | "icon";
    asChild?: boolean;
  }>;
  IconButton: React.ComponentType<{
    icon: React.ReactNode;
    onClick: React.MouseEventHandler<HTMLButtonElement>;
    className?: string;
    border?: boolean;
    type?: "button" | "submit" | "reset";
    dataAippSlot?: string;
    disabled?: boolean;
    title?: string;
  }>;
  Card: AippComponent;
  CardHeader: AippComponent;
  CardTitle: AippComponent;
  CardDescription: AippComponent;
  CardContent: AippComponent;
  CardFooter: AippComponent;
  Dialog: React.ComponentType<{ open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; children?: React.ReactNode }>;
  DialogContent: AippComponent<{ showCloseButton?: boolean }>;
  DialogHeader: AippComponent;
  DialogTitle: AippComponent;
  DialogDescription: AippComponent;
  Input: React.ComponentType<React.ComponentProps<"input">>;
  Textarea: React.ComponentType<React.ComponentProps<"textarea">>;
  Select: React.ComponentType<{ value?: string; defaultValue?: string; onValueChange?: (value: string) => void; disabled?: boolean; children?: React.ReactNode }>;
  SelectTrigger: AippComponent;
  SelectValue: React.ComponentType<{ placeholder?: string }>;
  SelectContent: AippComponent;
  SelectItem: AippComponent<{ value: string; disabled?: boolean }>;
  SelectLabel: AippComponent;
  SelectSeparator: AippComponent;
  Separator: AippComponent<{ orientation?: "horizontal" | "vertical" }>;
  Table: AippComponent;
  TableHeader: AippComponent;
  TableBody: AippComponent;
  TableRow: AippComponent;
  TableHead: AippComponent;
  TableCell: AippComponent;
  TableCaption: AippComponent;
}

/* ------------------------------------------------------------------ */
/* SystemApi                                                            */
/* ------------------------------------------------------------------ */

interface SystemApi {
  pluginId: number;
  pluginCode: string;

  // 无需权限
  listAssistants(): Promise<AippAssistantItem[]>;
  listModels(): Promise<AippModelItem[]>;
  /** 插件目录内的相对路径 → 窗口可加载的 URL（不允许 `..`） */
  assetUrl(relativePath: string): string;
  /** 插件私有键值，sessionId 默认 "global" */
  getData(key: string, sessionId?: string): Promise<string | null>;
  getAllData(sessionId?: string): Promise<Record<string, string | null>>;
  setData(key: string, value: string | null, sessionId?: string): Promise<void>;
  /** 单轮调用助手配置的模型，不写入任何会话 */
  runAssistantText(options: { assistantId: number | string; prompt: string; systemPrompt?: string; context?: string }): Promise<AippRunTextResult>;
  /** modelId 格式 `${code}%%${llm_provider_id}` */
  runModelText(options: { modelId: string; prompt: string; systemPrompt?: string; context?: string }): Promise<AippRunTextResult>;
  registerTheme(theme: AippThemeDefinition): void;
  unregisterTheme(themeId: string): void;
  listThemes(): Promise<AippThemeDefinition[]>;
  getDisplayConfig(): Promise<AippDisplayConfig>;
  applyTheme(themeId: string): Promise<void>;
  toast: { success(message: string): void; error(message: string): void; info(message: string): void; warning(message: string): void };
  ui: AippUiKit;

  // markdown.register
  registerMarkdownTag(registration: AippMarkdownTagRegistration): void;
  unregisterMarkdownTag(tagName: string): void;
  listMarkdownTags(): Promise<AippMarkdownTagRegistration[]>;

  // mcp.tool-component.register
  registerMcpToolComponent(registration: AippMcpToolComponentRegistration): void;
  unregisterMcpToolComponent(componentId: string): void;
  listMcpToolComponents(): Promise<AippMcpToolComponentRegistration[]>;

  /** register 需要 `hook.<hookName>` 权限，且 plugin.json 的 contributions.hooks 里声明同名 hook */
  hooks: {
    register(hookName: string, handler: AippHookHandler): void;
    unregister(hookName: string): void;
  };

  /** 只读查询业务库，需要 data.read.<database>；只允许单条 SELECT/WITH，默认最多 1000 行，上限 10000 */
  data: {
    query(request: { database: "conversation" | "assistant" | "llm" | "mcp" | "plugin" | "system" | "artifacts" | string; sql: string; params?: unknown[]; maxRows?: number }): Promise<AippSqlQueryResult>;
    schema(database: string): Promise<AippDatabaseSchema>;
  };

  /** 插件私有 SQLite（plugin_data/<code>.db），需要 plugin.storage；单条语句，禁止 ATTACH/DETACH/VACUUM INTO */
  storage: {
    query(request: { sql: string; params?: unknown[]; maxRows?: number }): Promise<AippSqlQueryResult>;
    execute(request: { sql: string; params?: unknown[] }): Promise<AippSqlExecuteResult>;
    schema(): Promise<AippDatabaseSchema>;
  };

  // conversation.read
  conversations: {
    getWithMessages(conversationId: number | string): Promise<AippConversationWithMessages>;
  };

  assistants: {
    /** assistant.read */
    getDetail(assistantId: number | string): Promise<AippAssistantDetail>;
    /** assistant.prompt.write；传 expectedPromptId / expectedOldPrompt 做乐观锁 */
    updatePrompt(request: { assistantId: number | string; prompt: string; expectedPromptId?: number; expectedOldPrompt?: string }): Promise<{ id: number; assistant_id: number; prompt: string }>;
  };

  /** assistant.config；读写 contributions.assistantFormFields 的值（均为字符串） */
  assistantConfig: {
    get(assistantId: number | string, key: string): Promise<string | null>;
    getAll(assistantId: number | string): Promise<Record<string, string | null>>;
    set(assistantId: number | string, key: string, value: string | null): Promise<void>;
  };

  /** conversation.write */
  actions: {
    /** 新建普通会话（名称默认“插件会话”），返回会话 ID */
    createConversation(request: { assistantId: number; conversationName?: string }): Promise<number>;
    /** messageType 只接受 user | assistant | response | system | tool_result | error */
    appendMessage(request: { conversationId: number; messageType: string; content: string; metadata?: unknown }): Promise<AippMessage>;
    updateMessageMetadata(request: { messageId: number; metadata?: unknown }): Promise<AippMessage>;
  };

  /** 图片生成：executeTask 需要 network.image-generation + conversation.write */
  imageGeneration: {
    executeTask(request: AippImageTaskRequest): Promise<{ taskId: string; attachmentId: number; fileName: string }>;
    testConnection(request: { provider: string; baseUrl: string; apiKey?: string }): Promise<void>;
    generateAndAttach(request: AippComfyUiGenerateRequest & { provider: "comfyui" }): Promise<{ promptId: string; attachmentId: number; fileName: string }>;
  };

  /** 兼容旧接口：network.comfyui（generateAndAttach 另需 conversation.write） */
  comfyui: {
    testConnection(request: { baseUrl: string }): Promise<void>;
    generateAndAttach(request: AippComfyUiGenerateRequest): Promise<{ promptId: string; attachmentId: number; fileName: string }>;
  };

  /** 直接调用 Tauri 命令。桌面端不做权限检查，移动端只放行白名单命令；有类型化 API 时不要用 */
  invoke<T = unknown>(command: string, args?: Record<string, unknown>): Promise<T>;
}

/* ------------------------------------------------------------------ */
/* 渲染上下文                                                           */
/* ------------------------------------------------------------------ */

/** contributions.views，location = conversation.sidebar */
interface AippSidebarViewContext { conversationId: string | number | null }

/** contributions.actions，location = conversation.title-actions */
interface AippTitleActionContext {
  conversationId: number | null;
  assistantId: number | null;
  conversationName: string;
  assistantName: string;
}

/** contributions.actions，location = conversation.message-actions */
interface AippMessageActionContext {
  conversationId: number;
  messageId: number;
  messageType: string;
  messageContent: string;
}

/** contributions.slots，location = chat.input.send-button-visual / chat.input.send-button-icon */
interface AippSendButtonSlotContext extends AippTitleActionContext {
  isResponding: boolean;
  inputText: string;
  fileCount: number;
  placement: string;
  isMobile: boolean;
  /** chat_ui 或 butler_experiment */
  windowLabel: string;
  activeTheme: string;
}

/* ------------------------------------------------------------------ */
/* 插件类                                                               */
/* ------------------------------------------------------------------ */

interface AippPlugin {
  /** 可选；宿主不读取，插件类型以 plugin.json 的 pluginTypes 为准 */
  config?(): { name?: string; type?: string[] };
  onPluginLoad?(systemApi: SystemApi): void | Promise<void>;
  renderView?(viewId: string, context?: Record<string, unknown>): React.ReactNode;
  renderAction?(actionId: string, context?: Record<string, unknown>): React.ReactNode;
  renderSlot?(slotId: string, context?: Record<string, unknown>): React.ReactNode;
}

/* ------------------------------------------------------------------ */
/* assistantType（仅桌面端）                                            */
/* ------------------------------------------------------------------ */

interface AippAddFieldOptions {
  fieldName: string;
  label: string;
  type: "select" | "textarea" | "input" | "password" | "checkbox" | "radio" | "static" | "custom" | "button" | "switch" | "model-select" | "mcp-select";
  fieldConfig?: {
    position?: "query" | "body" | "header" | "none";
    required?: boolean;
    hidden?: boolean;
    options?: { value: string; label: string; tooltip?: string }[];
    tips?: string;
    disabled?: boolean;
    onClick?: () => void;
  };
}

interface AippAssistantTypeApi {
  /** 第一个参数被忽略，传 1 即可；code 是写入 assistant.assistant_type 的数字 */
  typeRegist(pluginType: number, code: number, label: string, plugin: AippAssistantTypePlugin): void;
  addField(options: AippAddFieldOptions): void;
  changeFieldLabel(fieldName: string, label: string): void;
  addFieldTips(fieldName: string, tips: string): void;
  hideField(fieldName: string): void;
  /** 以下为保留接口，当前不生效 */
  forceFieldValue(fieldName: string, value: string): void;
  subTaskRegist(options: unknown): void;
  markdownRemarkRegist(component: unknown): void;
  runLogic(callback: (api: AippAssistantRunApi) => void): void;
}

interface AippAiResponse {
  conversation_id: number;
  request_prompt_result_with_context: string;
  error_message?: string | null;
}

interface AippAssistantRunApi {
  askAssistant(options: {
    question: string;
    assistantId: string;
    conversationId?: string;
    fileInfoList?: unknown[];
    overrideModelConfig?: Map<string, any>;
    overrideSystemPrompt?: string;
    overrideModelId?: string;
    overrideMcpConfig?: { allToolAutoRun?: boolean; toolAutoRun?: Record<string, boolean>; useNativeToolcall?: boolean; toolCallTimeout?: number };
    onCustomUserMessage?: (question: string, assistantId: string, conversationId?: string) => any;
    onCustomUserMessageComing?: (aiResponse: AippAiResponse) => void;
    onStreamMessageListener?: (payload: string, aiResponse: AippAiResponse, setResponding: (isFinish: boolean) => void) => void;
    suppressConversationSwitch?: boolean;
  }): Promise<AippAiResponse>;
  getUserInput(): string;
  getModelId(): string;
  getAssistantId(): string;
  /** 新会话时为空字符串 */
  getConversationId(): string;
  getConversationWithMessages(conversationId: number): Promise<AippConversationWithMessages>;
  /** 读取助手字段（prompt 或模型配置项） */
  getField(assistantId: string, fieldName: string): Promise<string>;
  /** 只改界面上的消息内容，不落库 */
  appendAiResponse(messageId: number, response: string): void;
  setAiResponse(messageId: number, response: string): void;
  /** 落库 */
  createMessage(markdownText: string, conversationId: number): Promise<AippMessage>;
  updateAssistantMessage(messageId: number, markdownText: string): Promise<void>;
  getMcpProvider(providerId: string): Promise<unknown | null>;
  buildMcpPrompt(providerIds: string[]): Promise<string>;
  getMcpToolCalls(conversationId?: number): Promise<unknown[]>;
  getMcpToolCall(callId: number): Promise<unknown | null>;
  /** 当前没有会话时新建会话并切换过去 */
  createConversation(systemPrompt: string, userPrompt: string): Promise<{ conversation_id: number; user_message_id: number | null; system_message_id: number | null }>;
  createDetachedConversation(options: { assistantId: string; systemPrompt?: string; userPrompt?: string; conversationName?: string }): Promise<{ conversation_id: number; user_message_id: number | null; system_message_id: number | null }>;
  /** 在独立会话里问一次并等待文本结果（默认最多等 120 秒） */
  askAssistantForText(options: {
    question: string;
    assistantId: string;
    overrideModelConfig?: Map<string, any>;
    overrideSystemPrompt?: string;
    overrideModelId?: string;
    systemPrompt?: string;
    conversationName?: string;
    maxWaitMs?: number;
    pollIntervalMs?: number;
  }): Promise<{ conversationId: number; text: string; responseMessageId?: number }>;
  /** 已移除，调用即抛错 */
  runSubTask(code: string, taskPrompt: string): Promise<never>;
  runSubTaskWithMcpLoop(code: string, taskPrompt: string, options: unknown): Promise<never>;
}

interface AippAssistantTypePlugin extends AippPlugin {
  onAssistantTypeInit(api: AippAssistantTypeApi): void;
  onAssistantTypeSelect?(api: AippAssistantTypeApi): void;
  onAssistantTypeRun(api: AippAssistantRunApi): void | Promise<unknown>;
}
