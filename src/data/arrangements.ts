import type {
  AiArrangementConfig,
  AiArrangementRequestResult,
  ArrangementDraft,
  ArrangementExecutionMode,
  ArrangementItem,
  ArrangementSource,
  ArrangementSourceKind,
  ArrangementStatus,
  ArrangementTimeKind,
} from "@/types/arrangement";
import type { RecordItem } from "@/types/record";

export const arrangementsStorageKey = "arkme-demo.arrangements";
export const arrangementAiConfigStorageKey = "arkme-demo.arrangementAiConfig";

export const defaultAiArrangementConfig: AiArrangementConfig = {
  baseUrl: "https://cc.claudepool.com",
  apiKey: "",
  model: "claude-opus-4-7",
};

const remoteArrangementTimeoutMs = 18_000;

const actionKeywords = [
  "安排",
  "提醒",
  "记得",
  "别忘",
  "帮我",
  "带",
  "买",
  "拿",
  "发",
  "提交",
  "处理",
  "开会",
  "预约",
  "挂号",
  "医院",
  "体检",
  "早餐",
  "来公司",
  "去一趟",
  "要去",
  "需要",
];

const timeKeywords = [
  "今天",
  "今晚",
  "明天",
  "后天",
  "上午",
  "中午",
  "下午",
  "晚上",
  "周一",
  "周二",
  "周三",
  "周四",
  "周五",
  "周六",
  "周日",
  "下周",
  "月底",
];

function readJsonValue(key: string): unknown {
  if (typeof window === "undefined") return null;

  try {
    const rawValue = window.localStorage.getItem(key);
    return rawValue ? JSON.parse(rawValue) : null;
  } catch {
    return null;
  }
}

function writeJsonValue(key: string, value: unknown) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage can be unavailable in strict private modes.
  }
}

function normalizeText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeTimestamp(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizeStringList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map(normalizeText).filter(Boolean);
}

function isArrangementStatus(value: unknown): value is ArrangementStatus {
  return value === "active" || value === "later" || value === "done";
}

function isArrangementTimeKind(value: unknown): value is ArrangementTimeKind {
  return value === "none" || value === "soft" || value === "date" || value === "datetime";
}

function isExecutionMode(value: unknown): value is ArrangementExecutionMode {
  return value === "manual" || value === "ai_assisted" || value === "ai_complete";
}

function isSourceKind(value: unknown): value is ArrangementSourceKind {
  return (
    value === "manual" ||
    value === "quick_note" ||
    value === "send_to_self" ||
    value === "conversation" ||
    value === "ai"
  );
}

function normalizeSource(value: unknown, fallbackIndex: number): ArrangementSource | null {
  if (!value || typeof value !== "object") return null;

  const source = value as Partial<ArrangementSource>;
  const text = normalizeText(source.text);
  if (!text) return null;

  const label = normalizeText(source.label) || "来源";
  const kind = isSourceKind(source.kind) ? source.kind : "quick_note";

  return {
    id: normalizeText(source.id) || `source-${fallbackIndex}`,
    kind,
    label,
    text,
    createdAt: normalizeTimestamp(source.createdAt, Date.now() + fallbackIndex),
    ...(normalizeText(source.recordUid) ? { recordUid: normalizeText(source.recordUid) } : {}),
    ...(source.sourceConversation ? { sourceConversation: source.sourceConversation } : {}),
  };
}

function normalizeArrangement(value: unknown, fallbackIndex: number): ArrangementItem | null {
  if (!value || typeof value !== "object") return null;

  const arrangement = value as Partial<ArrangementItem>;
  const title = normalizeText(arrangement.title);
  if (!title) return null;

  const createdAt = normalizeTimestamp(arrangement.createdAt, Date.now() + fallbackIndex);
  const status = isArrangementStatus(arrangement.status) ? arrangement.status : "active";
  const sources = Array.isArray(arrangement.sources)
    ? arrangement.sources
        .map((source, index) => normalizeSource(source, index))
        .filter((source): source is ArrangementSource => Boolean(source))
    : [];

  return {
    id: normalizeText(arrangement.id) || `arrangement-${fallbackIndex}`,
    title,
    note: normalizeText(arrangement.note),
    timeLabel: normalizeText(arrangement.timeLabel),
    dueAt:
      typeof arrangement.dueAt === "number" && Number.isFinite(arrangement.dueAt)
        ? arrangement.dueAt
        : undefined,
    timeKind: isArrangementTimeKind(arrangement.timeKind)
      ? arrangement.timeKind
      : arrangement.dueAt
        ? "datetime"
        : "none",
    people: normalizeStringList(arrangement.people),
    location: normalizeText(arrangement.location),
    reminder: normalizeText(arrangement.reminder),
    status,
    executionMode: isExecutionMode(arrangement.executionMode)
      ? arrangement.executionMode
      : "manual",
    confidence:
      typeof arrangement.confidence === "number" && Number.isFinite(arrangement.confidence)
        ? Math.min(1, Math.max(0, arrangement.confidence))
        : 1,
    sources,
    createdAt,
    updatedAt: normalizeTimestamp(arrangement.updatedAt, createdAt),
    completedAt:
      typeof arrangement.completedAt === "number" && Number.isFinite(arrangement.completedAt)
        ? arrangement.completedAt
        : undefined,
    deferredAt:
      typeof arrangement.deferredAt === "number" && Number.isFinite(arrangement.deferredAt)
        ? arrangement.deferredAt
        : undefined,
  };
}

export function getStoredArrangements() {
  const parsedValue = readJsonValue(arrangementsStorageKey);
  if (!Array.isArray(parsedValue)) return [];

  return parsedValue
    .map(normalizeArrangement)
    .filter((arrangement): arrangement is ArrangementItem => Boolean(arrangement));
}

export function persistArrangements(arrangements: ArrangementItem[]) {
  writeJsonValue(arrangementsStorageKey, arrangements);
}

export function getStoredAiArrangementConfig(): AiArrangementConfig {
  const parsedValue = readJsonValue(arrangementAiConfigStorageKey);
  if (!parsedValue || typeof parsedValue !== "object") return defaultAiArrangementConfig;

  const config = parsedValue as Partial<AiArrangementConfig>;
  return {
    baseUrl: normalizeText(config.baseUrl) || defaultAiArrangementConfig.baseUrl,
    apiKey: normalizeText(config.apiKey),
    model: normalizeText(config.model) || defaultAiArrangementConfig.model,
  };
}

export function persistAiArrangementConfig(config: AiArrangementConfig) {
  writeJsonValue(arrangementAiConfigStorageKey, {
    baseUrl: config.baseUrl.trim(),
    apiKey: config.apiKey.trim(),
    model: config.model.trim() || defaultAiArrangementConfig.model,
  });
}

export function createDemoArrangements(now = Date.now()): ArrangementItem[] {
  return [
    createArrangementFromDraft({
      id: "seed-hospital",
      title: "后天去医院复查鼻子恢复情况",
      note: "来自发给自己的计划和家人提醒，详情里保留上下文，避免重复创建多条相似安排。",
      timeLabel: "后天上午",
      dueAt: startOfDay(now + 2 * 24 * 60 * 60 * 1000) + 9 * 60 * 60 * 1000,
      timeKind: "datetime",
      people: ["我", "家人"],
      location: "医院",
      reminder: "当天早上轻提醒",
      executionMode: "manual",
      confidence: 0.92,
      reason: "示例安排",
      sources: [
        {
          id: "seed-source-hospital-1",
          kind: "send_to_self",
          label: "发给自己",
          text: "后天去一趟医院，看看鼻子恢复情况。",
          createdAt: now - 1000 * 60 * 60 * 5,
        },
        {
          id: "seed-source-hospital-2",
          kind: "conversation",
          label: "家人提醒",
          text: "一定记得去医院，知道吗？",
          createdAt: now - 1000 * 60 * 60 * 2,
        },
      ],
    }),
    createArrangementFromDraft({
      id: "seed-breakfast",
      title: "明天到公司帮面试官带早餐",
      note: "适合展示私聊中“对方请求 + 我答应”后生成安排的场景。",
      timeLabel: "明天到公司前",
      dueAt: startOfDay(now + 24 * 60 * 60 * 1000) + 8 * 60 * 60 * 1000,
      timeKind: "datetime",
      people: ["我", "面试官"],
      location: "公司",
      reminder: "明早出门前",
      executionMode: "manual",
      confidence: 0.86,
      reason: "示例安排",
      sources: [
        {
          id: "seed-source-breakfast",
          kind: "conversation",
          label: "面试官",
          text: "明天来公司帮我带个早餐。",
          createdAt: now - 1000 * 60 * 42,
        },
      ],
    }),
    {
      ...createArrangementFromDraft({
        id: "seed-later",
        title: "整理安排模块第二版 API Key 接入细节",
        note: "不阻塞第一版交付，放入以后再说，体现低焦虑处理。",
        timeLabel: "以后再说",
        timeKind: "soft",
        people: ["我"],
        location: "",
        reminder: "",
        executionMode: "ai_assisted",
        confidence: 1,
        reason: "示例安排",
        sources: [],
      }),
      status: "later",
      deferredAt: now - 1000 * 60 * 15,
    },
  ];
}

export function createArrangementFromDraft(draft: ArrangementDraft): ArrangementItem {
  const timestamp = Date.now();
  return {
    id: draft.id.startsWith("seed-")
      ? draft.id
      : `arrangement-${timestamp}-${Math.random().toString(36).slice(2, 7)}`,
    title: draft.title.trim(),
    note: draft.note.trim(),
    timeLabel: draft.timeLabel.trim(),
    dueAt: draft.dueAt,
    timeKind: draft.timeKind,
    people: draft.people.map((person) => person.trim()).filter(Boolean),
    location: draft.location.trim(),
    reminder: draft.reminder.trim(),
    status: "active",
    executionMode: draft.executionMode,
    confidence: Math.min(1, Math.max(0, draft.confidence)),
    sources: draft.sources,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function buildManualArrangementDraft(input: {
  title: string;
  note: string;
  timeLabel: string;
  dueAt?: number;
  people: string;
  location: string;
  reminder: string;
  executionMode: ArrangementExecutionMode;
}): ArrangementDraft {
  return {
    id: `manual-draft-${Date.now()}`,
    title: input.title.trim(),
    note: input.note.trim(),
    timeLabel: input.timeLabel.trim(),
    dueAt: input.dueAt,
    timeKind: input.dueAt ? "datetime" : input.timeLabel.trim() ? "soft" : "none",
    people: splitLooseList(input.people),
    location: input.location.trim(),
    reminder: input.reminder.trim(),
    executionMode: input.executionMode,
    confidence: 1,
    sources: [],
    reason: "用户手动创建",
  };
}

export function buildLocalArrangementDrafts(
  sourceRecords: RecordItem[],
  existingArrangements: ArrangementItem[]
): ArrangementDraft[] {
  const existingSourceTexts = new Set(
    existingArrangements.flatMap((arrangement) =>
      arrangement.sources.map((source) => normalizeComparableText(source.text))
    )
  );
  const existingTitles = existingArrangements.map((arrangement) =>
    normalizeComparableText(arrangement.title)
  );

  return sourceRecords
    .filter((record) => record.text_content.trim())
    .filter((record) => !existingSourceTexts.has(normalizeComparableText(record.text_content)))
    .map((record) => buildDraftFromRecord(record))
    .filter((draft): draft is ArrangementDraft => Boolean(draft))
    .filter((draft) => {
      const normalizedTitle = normalizeComparableText(draft.title);
      return !existingTitles.some(
        (title) => title && (title.includes(normalizedTitle) || normalizedTitle.includes(title))
      );
    })
    .slice(0, 5);
}

function buildDraftFromRecord(record: RecordItem): ArrangementDraft | null {
  const text = record.text_content.trim();
  const normalizedText = normalizeComparableText(text);
  const hasAction = actionKeywords.some((keyword) => normalizedText.includes(keyword));
  const hasTime = timeKeywords.some((keyword) => normalizedText.includes(keyword));

  if (!hasAction || !hasTime) return null;

  const sourceLabel = record.sourceConversation?.label ?? "快记";
  const timeInfo = inferTimeInfo(text, record.send_at);
  const sourceKind: ArrangementSourceKind =
    record.sourceConversation?.type === "self"
      ? "send_to_self"
      : record.sourceConversation?.type === "test"
        ? "conversation"
        : "quick_note";
  const title = inferTitle(text, sourceLabel);
  const people = inferPeople(text, sourceLabel);
  const location = inferLocation(text);

  return {
    id: `local-draft-${record.uid}`,
    title,
    note: "由本地规则从来源内容中识别，建议确认后加入安排。",
    timeLabel: timeInfo.timeLabel,
    dueAt: timeInfo.dueAt,
    timeKind: timeInfo.timeKind,
    people,
    location,
    reminder: timeInfo.timeLabel ? "开始前轻提醒" : "",
    executionMode: "manual",
    confidence: Math.min(0.9, hasTime ? 0.78 : 0.62),
    sources: [
      {
        id: `source-${record.uid}`,
        kind: sourceKind,
        label: sourceLabel,
        text,
        createdAt: record.send_at,
        recordUid: record.uid,
        ...(record.sourceConversation
          ? { sourceConversation: record.sourceConversation }
          : {}),
      },
    ],
    reason: "包含时间和行动意图",
  };
}

function inferTimeInfo(
  text: string,
  baseTime: number
): Pick<ArrangementDraft, "timeLabel" | "dueAt" | "timeKind"> {
  const hour = text.includes("晚上") || text.includes("今晚")
    ? 19
    : text.includes("下午")
      ? 15
      : text.includes("中午")
        ? 12
        : 9;

  if (text.includes("后天")) {
    return {
      timeLabel: text.includes("上午") ? "后天上午" : "后天",
      dueAt: startOfDay(baseTime + 2 * 24 * 60 * 60 * 1000) + hour * 60 * 60 * 1000,
      timeKind: "datetime",
    };
  }

  if (text.includes("明天")) {
    return {
      timeLabel: text.includes("来公司") ? "明天到公司前" : "明天",
      dueAt: startOfDay(baseTime + 24 * 60 * 60 * 1000) + hour * 60 * 60 * 1000,
      timeKind: "datetime",
    };
  }

  if (text.includes("今天") || text.includes("今晚")) {
    return {
      timeLabel: text.includes("今晚") ? "今晚" : "今天",
      dueAt: startOfDay(baseTime) + hour * 60 * 60 * 1000,
      timeKind: "datetime",
    };
  }

  const weekMatch = text.match(/下?周[一二三四五六日天]/);
  if (weekMatch) {
    return {
      timeLabel: weekMatch[0],
      timeKind: "soft",
    };
  }

  return {
    timeLabel: "待确认时间",
    timeKind: "soft",
  };
}

function inferTitle(text: string, sourceLabel: string) {
  const trimmed = text
    .replace(/[，。！？!?,.]/g, " ")
    .replace(/^(好的|好|嗯|我回复|他说|她说|一定|记得|提醒我)/, "")
    .trim();

  if (trimmed.includes("带") && trimmed.includes("早餐")) {
    return sourceLabel && sourceLabel !== "快记"
      ? `明天到公司帮${sourceLabel}带早餐`
      : "明天到公司带早餐";
  }

  if (trimmed.includes("医院") || trimmed.includes("体检") || trimmed.includes("挂号")) {
    return trimmed.includes("鼻子") ? "去医院确认鼻子恢复情况" : "去医院处理身体检查";
  }

  return trimmed.length > 28 ? trimmed.slice(0, 28) : trimmed;
}

function inferPeople(text: string, sourceLabel: string) {
  const people = new Set<string>(["我"]);
  if (sourceLabel && sourceLabel !== "快记" && sourceLabel !== "发给自己") {
    people.add(sourceLabel);
  }
  if (text.includes("爸爸")) people.add("爸爸");
  if (text.includes("姐姐")) people.add("姐姐");
  if (text.includes("家人")) people.add("家人");
  return [...people];
}

function inferLocation(text: string) {
  if (text.includes("公司")) return "公司";
  if (text.includes("医院") || text.includes("体检") || text.includes("挂号")) return "医院";
  if (text.includes("家")) return "家";
  return "";
}

export async function buildAiArrangementDrafts(
  sourceRecords: RecordItem[],
  existingArrangements: ArrangementItem[],
  config: AiArrangementConfig
): Promise<AiArrangementRequestResult> {
  const localDrafts = buildLocalArrangementDrafts(sourceRecords, existingArrangements);
  if (!config.apiKey.trim()) {
    return {
      drafts: localDrafts,
      mode: "local",
      message: localDrafts.length > 0
        ? "未配置 API Key，已用本地规则识别候选安排。"
        : "未配置 API Key，且本地暂未识别到新的候选安排。",
    };
  }

  const remoteDrafts = await requestRemoteArrangementDrafts(
    sourceRecords,
    existingArrangements,
    config
  );

  return {
    drafts: remoteDrafts.length > 0 ? remoteDrafts : localDrafts,
    mode: "remote",
    message: remoteDrafts.length > 0
      ? "Claude 已识别出候选安排，请确认后加入。"
      : "Claude 暂未识别出新安排，已保留本地规则候选。",
  };
}

async function requestRemoteArrangementDrafts(
  sourceRecords: RecordItem[],
  existingArrangements: ArrangementItem[],
  config: AiArrangementConfig
) {
  const baseUrl = (config.baseUrl.trim() || defaultAiArrangementConfig.baseUrl).replace(
    /\/+$/,
    ""
  );
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(
    () => controller.abort(),
    remoteArrangementTimeoutMs
  );
  let response: Response;

  try {
    response = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model.trim() || defaultAiArrangementConfig.model,
        max_tokens: 900,
        messages: [
          {
            role: "system",
            content:
              "你是即我 App 的安排识别引擎。只输出 JSON，不要解释。安排是未来需要执行或跟进的事项，不要输出已经完成或纯信息记录。",
          },
          {
            role: "user",
            content: buildRemotePrompt(sourceRecords, existingArrangements),
          },
        ],
      }),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("AI 请求超时");
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }

  if (!response.ok) {
    throw new Error(`AI 请求失败：HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content ?? "";
  const parsedDrafts = parseRemoteDrafts(content, sourceRecords);
  return parsedDrafts.slice(0, 5);
}

function buildRemotePrompt(sourceRecords: RecordItem[], existingArrangements: ArrangementItem[]) {
  const records = sourceRecords
    .slice(-20)
    .map((record) => ({
      uid: record.uid,
      text: record.text_content,
      sourceLabel: record.sourceConversation?.label ?? "快记",
      sentAt: new Date(record.send_at).toISOString(),
    }));
  const existing = existingArrangements.map((arrangement) => ({
    title: arrangement.title,
    status: arrangement.status,
    timeLabel: arrangement.timeLabel,
  }));

  return JSON.stringify({
    task:
      "从 records 中识别候选安排。需要考虑时间、人物、地点、是否要用户确认，以及是否与 existing 已有安排相似。输出格式为 {\"arrangements\":[...]}。",
    outputSchema: {
      arrangements: [
        {
          title: "string",
          note: "string",
          timeLabel: "string",
          people: ["string"],
          location: "string",
          reminder: "string",
          executionMode: "manual|ai_assisted|ai_complete",
          confidence: 0.86,
          sourceRecordUid: "string",
          reason: "string",
        },
      ],
    },
    records,
    existing,
  });
}

function parseRemoteDrafts(content: string, sourceRecords: RecordItem[]): ArrangementDraft[] {
  const jsonText = extractJsonObject(content);
  if (!jsonText) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return [];
  }

  const arrangements = (parsed as { arrangements?: unknown }).arrangements;
  if (!Array.isArray(arrangements)) return [];

  return arrangements
    .map((value, index) => normalizeRemoteDraft(value, sourceRecords, index))
    .filter((draft): draft is ArrangementDraft => Boolean(draft));
}

function normalizeRemoteDraft(
  value: unknown,
  sourceRecords: RecordItem[],
  index: number
): ArrangementDraft | null {
  if (!value || typeof value !== "object") return null;

  const draft = value as {
    title?: unknown;
    note?: unknown;
    timeLabel?: unknown;
    people?: unknown;
    location?: unknown;
    reminder?: unknown;
    executionMode?: unknown;
    confidence?: unknown;
    sourceRecordUid?: unknown;
    reason?: unknown;
  };
  const title = normalizeText(draft.title);
  if (!title) return null;

  const sourceRecordUid = normalizeText(draft.sourceRecordUid);
  const sourceRecord = sourceRecords.find((record) => record.uid === sourceRecordUid);
  const sources: ArrangementSource[] = sourceRecord
    ? [
        {
          id: `remote-source-${sourceRecord.uid}`,
          kind:
            sourceRecord.sourceConversation?.type === "self"
              ? "send_to_self"
              : sourceRecord.sourceConversation?.type === "test"
                ? "conversation"
                : "quick_note",
          label: sourceRecord.sourceConversation?.label ?? "快记",
          text: sourceRecord.text_content,
          createdAt: sourceRecord.send_at,
          recordUid: sourceRecord.uid,
          ...(sourceRecord.sourceConversation
            ? { sourceConversation: sourceRecord.sourceConversation }
            : {}),
        },
      ]
    : [];

  return {
    id: `remote-draft-${Date.now()}-${index}`,
    title,
    note: normalizeText(draft.note),
    timeLabel: normalizeText(draft.timeLabel),
    timeKind: normalizeText(draft.timeLabel) ? "soft" : "none",
    people: normalizeStringList(draft.people),
    location: normalizeText(draft.location),
    reminder: normalizeText(draft.reminder),
    executionMode: isExecutionMode(draft.executionMode) ? draft.executionMode : "manual",
    confidence:
      typeof draft.confidence === "number" && Number.isFinite(draft.confidence)
        ? Math.min(1, Math.max(0, draft.confidence))
        : 0.72,
    sources,
    reason: normalizeText(draft.reason) || "Claude 识别",
  };
}

function extractJsonObject(content: string) {
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return "";
  return content.slice(start, end + 1);
}

function splitLooseList(value: string) {
  return value
    .split(/[、,，\s]+/g)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeComparableText(value: string) {
  return value.replace(/\s+/g, "").replace(/[，。！？!?,.]/g, "").toLowerCase();
}

function startOfDay(timestamp: number) {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}
