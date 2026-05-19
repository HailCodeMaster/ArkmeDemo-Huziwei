import React from "react";
import {
  buildAiArrangementDrafts,
  buildManualArrangementDraft,
  createArrangementFromDraft,
  createDemoArrangements,
  defaultAiArrangementConfig,
  getStoredAiArrangementConfig,
  getStoredArrangements,
  persistAiArrangementConfig,
  persistArrangements,
} from "@/data/arrangements";
import { cn } from "@/lib/utils";
import type {
  AiArrangementConfig,
  ArrangementDraft,
  ArrangementExecutionMode,
  ArrangementItem,
  ArrangementStatus,
} from "@/types/arrangement";
import type { RecordItem, RecordSourceConversation } from "@/types/record";

type ArrangementsProps = {
  sourceRecords: RecordItem[];
  onOpenSourceConversation?: (source: RecordSourceConversation) => void;
};

type ArrangementTab = "active" | "later" | "done";

const arrangementTabs: Array<{ key: ArrangementTab; label: string }> = [
  { key: "active", label: "关注中" },
  { key: "later", label: "以后再说" },
  { key: "done", label: "已完成" },
];

const aiConnectionTimeoutMs = 12_000;

export default function Arrangements({
  sourceRecords,
  onOpenSourceConversation,
}: ArrangementsProps) {
  const [arrangements, setArrangements] = React.useState<ArrangementItem[]>(() => {
    const storedArrangements = getStoredArrangements();
    return storedArrangements.length > 0 ? storedArrangements : createDemoArrangements();
  });
  const [aiConfig, setAiConfig] = React.useState(getStoredAiArrangementConfig);
  const [activeTab, setActiveTab] = React.useState<ArrangementTab>("active");
  const [showComposer, setShowComposer] = React.useState(false);
  const [showAiConfig, setShowAiConfig] = React.useState(false);
  const [selectedArrangement, setSelectedArrangement] =
    React.useState<ArrangementItem | null>(null);
  const [candidateDrafts, setCandidateDrafts] = React.useState<ArrangementDraft[]>([]);
  const [recognitionMessage, setRecognitionMessage] = React.useState(
    "先把安排托住，再决定什么时候处理。"
  );
  const [recognitionLoading, setRecognitionLoading] = React.useState(false);

  React.useEffect(() => {
    persistArrangements(arrangements);
  }, [arrangements]);

  const activeArrangements = arrangements.filter((item) => item.status === "active");
  const laterArrangements = arrangements.filter((item) => item.status === "later");
  const doneArrangements = arrangements.filter((item) => item.status === "done");
  const visibleArrangements = arrangements
    .filter((item) => item.status === activeTab)
    .sort(sortArrangements);
  const nextArrangement = activeArrangements.sort(sortArrangements)[0] ?? null;

  const scanArrangementCandidates = React.useCallback(async () => {
    setRecognitionLoading(true);
    setRecognitionMessage("正在从快记和对话里识别安排...");

    try {
      const result = await buildAiArrangementDrafts(sourceRecords, arrangements, aiConfig);
      setCandidateDrafts(result.drafts);
      setRecognitionMessage(result.message);
    } catch (error) {
      const fallbackResult = await buildAiArrangementDrafts(sourceRecords, arrangements, {
        ...aiConfig,
        apiKey: "",
      });
      setCandidateDrafts(fallbackResult.drafts);
      setRecognitionMessage(
        error instanceof Error
          ? `${error.message}，已退回本地规则识别。`
          : "AI 识别失败，已退回本地规则识别。"
      );
    } finally {
      setRecognitionLoading(false);
    }
  }, [aiConfig, arrangements, sourceRecords]);

  const createArrangement = React.useCallback((draft: ArrangementDraft) => {
    const arrangement = createArrangementFromDraft(draft);
    setArrangements((current) => [arrangement, ...current]);
    setActiveTab("active");
    setShowComposer(false);
    setCandidateDrafts((current) => current.filter((item) => item.id !== draft.id));
    setSelectedArrangement(arrangement);
  }, []);

  const updateArrangementStatus = React.useCallback(
    (arrangementId: string, status: ArrangementStatus) => {
      const timestamp = Date.now();
      setArrangements((current) =>
        current.map((item) =>
          item.id === arrangementId
            ? {
                ...item,
                status,
                updatedAt: timestamp,
                ...(status === "done" ? { completedAt: timestamp } : {}),
                ...(status === "later" ? { deferredAt: timestamp } : {}),
              }
            : item
        )
      );
      setSelectedArrangement((current) =>
        current?.id === arrangementId
          ? {
              ...current,
              status,
              updatedAt: timestamp,
              ...(status === "done" ? { completedAt: timestamp } : {}),
              ...(status === "later" ? { deferredAt: timestamp } : {}),
            }
          : current
      );
    },
    []
  );

  const saveAiConfig = (nextConfig: AiArrangementConfig) => {
    setAiConfig(nextConfig);
    persistAiArrangementConfig(nextConfig);
    setShowAiConfig(false);
  };

  return (
    <div className="flex h-full flex-col bg-bg">
      <header className="shrink-0 bg-bg px-4 pb-3 pt-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[22px] font-semibold leading-7 text-text">安排</h1>
            <p className="mt-0.5 text-xs leading-4 text-text-muted">
              把还没发生但值得被托住的事放在这里
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-text shadow-[var(--mine-card-shadow)] transition active:scale-[0.96]"
              onClick={() => setShowAiConfig(true)}
              aria-label="AI 配置"
            >
              <SparkIcon className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-on-primary shadow-[0_8px_18px_rgba(9,184,62,0.2)] transition active:scale-[0.96]"
              onClick={() => setShowComposer(true)}
              aria-label="新建安排"
            >
              <PlusIcon className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5">
        <section className="rounded-[12px] border border-[var(--record-card-border)] bg-[var(--record-card-bg)] px-3.5 pb-3 pt-3 shadow-[var(--mine-card-shadow)]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-medium leading-5 text-text-muted">
                当前最值得看见
              </p>
              <h2 className="mt-1 line-clamp-2 text-[18px] font-semibold leading-6 text-text">
                {nextArrangement?.title ?? "暂时没有必须立刻处理的安排"}
              </h2>
              <p className="mt-2 text-xs leading-5 text-text-muted">
                {nextArrangement
                  ? `${nextArrangement.timeLabel || "时间待确认"} · ${formatSourceSummary(nextArrangement)}`
                  : "没有安排也是一种状态，之后再从快记和对话里慢慢浮现。"}
              </p>
            </div>
            <div className="shrink-0 rounded-[10px] bg-primary-soft px-2.5 py-2 text-center text-primary">
              <p className="text-[20px] font-semibold leading-6">{activeArrangements.length}</p>
              <p className="mt-px text-[10px] leading-3">关注中</p>
            </div>
          </div>
        </section>

        <section className="mt-3 grid grid-cols-7 gap-1.5">
          {buildCalendarStrip(arrangements).map((day) => (
            <div
              key={day.key}
              className={cn(
                "flex min-h-[58px] flex-col items-center justify-center rounded-[10px] border text-center",
                day.count > 0
                  ? "border-primary/30 bg-primary-soft text-primary"
                  : "border-transparent bg-surface text-text-tertiary"
              )}
            >
              <span className="text-[10px] leading-3">{day.weekday}</span>
              <span className="mt-1 text-[15px] font-semibold leading-4">{day.day}</span>
              <span
                className={cn(
                  "mt-1 h-1.5 w-1.5 rounded-full",
                  day.count > 0 ? "bg-primary" : "bg-transparent"
                )}
              />
            </div>
          ))}
        </section>

        <section className="mt-3 rounded-[12px] border border-[var(--record-card-border)] bg-surface px-3 pb-3 pt-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <SparkIcon className="h-4 w-4 text-primary" />
                <h2 className="text-[15px] font-semibold leading-5 text-text">
                  AI 识别待确认
                </h2>
              </div>
              <p className="mt-1 text-xs leading-5 text-text-muted">
                {recognitionMessage}
              </p>
            </div>
            <button
              type="button"
              className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-medium leading-4 text-on-primary transition active:scale-[0.98] disabled:opacity-60"
              onClick={scanArrangementCandidates}
              disabled={recognitionLoading}
            >
              {recognitionLoading ? "识别中" : "重新识别"}
            </button>
          </div>

          {candidateDrafts.length > 0 && (
            <div className="mt-3 space-y-2">
              {candidateDrafts.map((draft) => (
                <CandidateDraftCard
                  key={draft.id}
                  draft={draft}
                  onCreate={() => createArrangement(draft)}
                  onDismiss={() =>
                    setCandidateDrafts((current) =>
                      current.filter((item) => item.id !== draft.id)
                    )
                  }
                />
              ))}
            </div>
          )}
        </section>

        <div className="sticky top-0 z-10 -mx-4 mt-3 bg-bg/95 px-4 py-2 backdrop-blur">
          <div className="grid grid-cols-3 rounded-[12px] bg-surface p-1">
            {arrangementTabs.map((tab) => {
              const active = tab.key === activeTab;
              const count =
                tab.key === "active"
                  ? activeArrangements.length
                  : tab.key === "later"
                    ? laterArrangements.length
                    : doneArrangements.length;
              return (
                <button
                  key={tab.key}
                  type="button"
                  className={cn(
                    "flex h-9 items-center justify-center rounded-[9px] text-xs leading-4 transition active:scale-[0.98]",
                    active
                      ? "bg-bg font-semibold text-text shadow-[0_1px_4px_rgba(0,0,0,0.04)]"
                      : "text-text-tertiary"
                  )}
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.label}
                  <span className="ml-1 text-[10px]">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <section className="mt-2 space-y-2.5">
          {visibleArrangements.length > 0 ? (
            visibleArrangements.map((arrangement) => (
              <ArrangementCard
                key={arrangement.id}
                arrangement={arrangement}
                onOpen={() => setSelectedArrangement(arrangement)}
                onSetStatus={updateArrangementStatus}
              />
            ))
          ) : (
            <EmptyArrangementState activeTab={activeTab} />
          )}
        </section>
      </div>

      {showComposer && (
        <ArrangementComposer
          onClose={() => setShowComposer(false)}
          onCreate={createArrangement}
        />
      )}

      {showAiConfig && (
        <AiConfigSheet
          config={aiConfig}
          onClose={() => setShowAiConfig(false)}
          onSave={saveAiConfig}
        />
      )}

      {selectedArrangement && (
        <ArrangementDetailSheet
          arrangement={selectedArrangement}
          onClose={() => setSelectedArrangement(null)}
          onSetStatus={updateArrangementStatus}
          onOpenSourceConversation={onOpenSourceConversation}
        />
      )}
    </div>
  );
}

function CandidateDraftCard({
  draft,
  onCreate,
  onDismiss,
}: {
  draft: ArrangementDraft;
  onCreate: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="rounded-[10px] bg-bg px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-semibold leading-5 text-text">
            {draft.title}
          </p>
          <p className="mt-1 text-[11px] leading-4 text-text-muted">
            {draft.timeLabel || "时间待确认"} · 置信度 {Math.round(draft.confidence * 100)}%
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            className="rounded-full bg-surface px-2 py-1 text-[11px] leading-4 text-text-muted transition active:scale-[0.98]"
            onClick={onDismiss}
          >
            忽略
          </button>
          <button
            type="button"
            className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-medium leading-4 text-on-primary transition active:scale-[0.98]"
            onClick={onCreate}
          >
            加入
          </button>
        </div>
      </div>
      {draft.sources[0] && (
        <p className="mt-2 line-clamp-2 rounded-[8px] bg-surface px-2 py-1.5 text-[11px] leading-4 text-text-muted">
          {draft.sources[0].label}：{draft.sources[0].text}
        </p>
      )}
    </div>
  );
}

function ArrangementCard({
  arrangement,
  onOpen,
  onSetStatus,
}: {
  arrangement: ArrangementItem;
  onOpen: () => void;
  onSetStatus: (arrangementId: string, status: ArrangementStatus) => void;
}) {
  const isDone = arrangement.status === "done";
  const isLater = arrangement.status === "later";

  return (
    <article className="rounded-[12px] border border-[var(--record-card-border)] bg-[var(--record-card-bg)] px-3.5 pb-3 pt-3 shadow-[var(--mine-card-shadow)]">
      <button type="button" className="w-full text-left" onClick={onOpen}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusPill status={arrangement.status} />
              <ExecutionPill mode={arrangement.executionMode} />
            </div>
            <h2 className={cn(
              "mt-2 line-clamp-2 text-[16px] font-semibold leading-[22px]",
              isDone ? "text-text-tertiary line-through decoration-text-disabled" : "text-text"
            )}>
              {arrangement.title}
            </h2>
          </div>
          <span className="shrink-0 rounded-full bg-bg px-2 py-1 text-[11px] leading-4 text-text-muted">
            {arrangement.timeLabel || "待定"}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {arrangement.people.slice(0, 3).map((person) => (
            <InfoChip key={person}>{person}</InfoChip>
          ))}
          {arrangement.location && <InfoChip>{arrangement.location}</InfoChip>}
          {arrangement.sources.length > 0 && (
            <InfoChip>{arrangement.sources.length} 条上下文</InfoChip>
          )}
        </div>

        {arrangement.note && (
          <p className="mt-2 line-clamp-2 text-xs leading-5 text-text-muted">
            {arrangement.note}
          </p>
        )}
      </button>

      <div className="mt-3 flex items-center gap-2">
        {!isDone && (
          <button
            type="button"
            className="flex h-8 flex-1 items-center justify-center rounded-full bg-primary text-xs font-medium text-on-primary transition active:scale-[0.98]"
            onClick={() => onSetStatus(arrangement.id, "done")}
          >
            完成
          </button>
        )}
        {!isLater && !isDone && (
          <button
            type="button"
            className="flex h-8 flex-1 items-center justify-center rounded-full bg-bg text-xs font-medium text-text-muted transition active:scale-[0.98]"
            onClick={() => onSetStatus(arrangement.id, "later")}
          >
            以后再说
          </button>
        )}
        {(isLater || isDone) && (
          <button
            type="button"
            className="flex h-8 flex-1 items-center justify-center rounded-full bg-bg text-xs font-medium text-text transition active:scale-[0.98]"
            onClick={() => onSetStatus(arrangement.id, "active")}
          >
            重新关注
          </button>
        )}
        <button
          type="button"
          className="flex h-8 flex-1 items-center justify-center rounded-full bg-bg text-xs font-medium text-text-muted transition active:scale-[0.98]"
          onClick={onOpen}
        >
          详情
        </button>
      </div>
    </article>
  );
}

function ArrangementComposer({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (draft: ArrangementDraft) => void;
}) {
  const [title, setTitle] = React.useState("");
  const [note, setNote] = React.useState("");
  const [timeLabel, setTimeLabel] = React.useState("");
  const [dueAtText, setDueAtText] = React.useState("");
  const [people, setPeople] = React.useState("");
  const [location, setLocation] = React.useState("");
  const [reminder, setReminder] = React.useState("");
  const [executionMode, setExecutionMode] =
    React.useState<ArrangementExecutionMode>("manual");

  const canCreate = Boolean(title.trim());

  const handleSubmit = () => {
    if (!canCreate) return;

    onCreate(
      buildManualArrangementDraft({
        title,
        note,
        timeLabel,
        dueAt: parseManualDueAt(dueAtText),
        people,
        location,
        reminder,
        executionMode,
      })
    );
  };

  return (
    <SheetFrame title="新建安排" onClose={onClose}>
      <div className="space-y-3">
        <FieldLabel label="安排内容">
          <textarea
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="min-h-[74px] w-full resize-none rounded-[10px] border border-border bg-bg px-3 py-2 text-sm leading-5 text-text outline-none focus:border-primary"
            placeholder="比如：后天去医院复查"
          />
        </FieldLabel>
        <div className="grid grid-cols-2 gap-2">
          <FieldLabel label="时间描述">
            <input
              value={timeLabel}
              onChange={(event) => setTimeLabel(event.target.value)}
              className="h-10 w-full rounded-[10px] border border-border bg-bg px-3 text-sm text-text outline-none focus:border-primary"
              placeholder="明天上午"
            />
          </FieldLabel>
          <FieldLabel label="精确时间">
            <input
              value={dueAtText}
              onChange={(event) => setDueAtText(event.target.value)}
              className="h-10 w-full rounded-[10px] border border-border bg-bg px-3 text-sm text-text outline-none focus:border-primary"
              placeholder="5月21日 09:00"
            />
          </FieldLabel>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <FieldLabel label="相关人">
            <input
              value={people}
              onChange={(event) => setPeople(event.target.value)}
              className="h-10 w-full rounded-[10px] border border-border bg-bg px-3 text-sm text-text outline-none focus:border-primary"
              placeholder="我、爸爸"
            />
          </FieldLabel>
          <FieldLabel label="地点">
            <input
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              className="h-10 w-full rounded-[10px] border border-border bg-bg px-3 text-sm text-text outline-none focus:border-primary"
              placeholder="医院"
            />
          </FieldLabel>
        </div>
        <FieldLabel label="提醒方式">
          <input
            value={reminder}
            onChange={(event) => setReminder(event.target.value)}
            className="h-10 w-full rounded-[10px] border border-border bg-bg px-3 text-sm text-text outline-none focus:border-primary"
            placeholder="当天早上轻提醒"
          />
        </FieldLabel>
        <FieldLabel label="执行方式">
          <div className="grid grid-cols-3 gap-2">
            {executionOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={cn(
                  "min-h-[48px] rounded-[10px] border px-2 text-xs leading-4 transition active:scale-[0.98]",
                  executionMode === option.value
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-border bg-bg text-text-muted"
                )}
                onClick={() => setExecutionMode(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </FieldLabel>
        <FieldLabel label="补充说明">
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="min-h-[64px] w-full resize-none rounded-[10px] border border-border bg-bg px-3 py-2 text-sm leading-5 text-text outline-none focus:border-primary"
            placeholder="为什么这件事值得被安排？"
          />
        </FieldLabel>
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            className="h-11 flex-1 rounded-full bg-bg text-sm font-medium text-text-muted transition active:scale-[0.98]"
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            className="h-11 flex-1 rounded-full bg-primary text-sm font-medium text-on-primary transition active:scale-[0.98] disabled:opacity-50"
            disabled={!canCreate}
            onClick={handleSubmit}
          >
            加入安排
          </button>
        </div>
      </div>
    </SheetFrame>
  );
}

function AiConfigSheet({
  config,
  onClose,
  onSave,
}: {
  config: AiArrangementConfig;
  onClose: () => void;
  onSave: (config: AiArrangementConfig) => void;
}) {
  const [baseUrl, setBaseUrl] = React.useState(config.baseUrl);
  const [apiKey, setApiKey] = React.useState(config.apiKey);
  const [model, setModel] = React.useState(config.model);
  const [testMessage, setTestMessage] = React.useState("");
  const [testing, setTesting] = React.useState(false);

  const testConnection = async () => {
    if (!apiKey.trim()) {
      setTestMessage("先输入 API Key。");
      return;
    }

    setTesting(true);
    setTestMessage("正在测试...");
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(
      () => controller.abort(),
      aiConnectionTimeoutMs
    );
    const resolvedBaseUrl = (baseUrl.trim() || defaultAiArrangementConfig.baseUrl).replace(
      /\/+$/,
      ""
    );
    const resolvedModel = model.trim() || defaultAiArrangementConfig.model;
    try {
      const response = await fetch(`${resolvedBaseUrl}/v1/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: resolvedModel,
          max_tokens: 8,
          messages: [{ role: "user", content: "Reply OK only." }],
        }),
      });
      setTestMessage(response.ok ? "连接可用。" : `连接失败：HTTP ${response.status}`);
    } catch (error) {
      setTestMessage(
        error instanceof Error && error.name === "AbortError"
          ? "测试超时，请稍后重试；主流程会自动退回本地识别。"
          : "浏览器请求失败，可能是网络或 CORS 限制。"
      );
    } finally {
      globalThis.clearTimeout(timeoutId);
      setTesting(false);
    }
  };

  return (
    <SheetFrame title="AI 能力配置" onClose={onClose}>
      <div className="space-y-3">
        <p className="rounded-[10px] bg-primary-soft px-3 py-2 text-xs leading-5 text-primary">
          API Key 仅保存在本地浏览器，用于从快记和对话中识别候选安排；未配置时仍可使用本地规则识别。
        </p>
        <FieldLabel label="Base URL">
          <input
            value={baseUrl}
            onChange={(event) => {
              setBaseUrl(event.target.value);
              setTestMessage("");
            }}
            className="h-10 w-full rounded-[10px] border border-border bg-bg px-3 text-sm text-text outline-none focus:border-primary"
            autoComplete="off"
          />
        </FieldLabel>
        <FieldLabel label="API Key">
          <input
            type="password"
            value={apiKey}
            onChange={(event) => {
              setApiKey(event.target.value);
              setTestMessage("");
            }}
            className="h-10 w-full rounded-[10px] border border-border bg-bg px-3 text-sm text-text outline-none focus:border-primary"
            placeholder="sk-..."
            autoComplete="off"
            spellCheck={false}
          />
        </FieldLabel>
        <FieldLabel label="模型">
          <input
            value={model}
            onChange={(event) => {
              setModel(event.target.value);
              setTestMessage("");
            }}
            className="h-10 w-full rounded-[10px] border border-border bg-bg px-3 text-sm text-text outline-none focus:border-primary"
            placeholder={defaultAiArrangementConfig.model}
            autoComplete="off"
            spellCheck={false}
          />
        </FieldLabel>
        {testMessage && (
          <p className="rounded-[10px] bg-bg px-3 py-2 text-xs leading-5 text-text-muted">
            {testMessage}
          </p>
        )}
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            className="h-11 flex-1 rounded-full bg-bg text-sm font-medium text-text-muted transition active:scale-[0.98] disabled:opacity-60"
            disabled={testing}
            onClick={testConnection}
          >
            {testing ? "测试中" : "测试连接"}
          </button>
          <button
            type="button"
            className="h-11 flex-1 rounded-full bg-primary text-sm font-medium text-on-primary transition active:scale-[0.98]"
            onClick={() =>
              onSave({
                baseUrl: baseUrl.trim() || defaultAiArrangementConfig.baseUrl,
                apiKey: apiKey.trim(),
                model: model.trim() || defaultAiArrangementConfig.model,
              })
            }
          >
            保存
          </button>
        </div>
      </div>
    </SheetFrame>
  );
}

function ArrangementDetailSheet({
  arrangement,
  onClose,
  onSetStatus,
  onOpenSourceConversation,
}: {
  arrangement: ArrangementItem;
  onClose: () => void;
  onSetStatus: (arrangementId: string, status: ArrangementStatus) => void;
  onOpenSourceConversation?: (source: RecordSourceConversation) => void;
}) {
  return (
    <SheetFrame title="安排详情" onClose={onClose}>
      <div>
        <div className="flex flex-wrap gap-1.5">
          <StatusPill status={arrangement.status} />
          <ExecutionPill mode={arrangement.executionMode} />
          <InfoChip>{arrangement.timeLabel || "时间待确认"}</InfoChip>
        </div>
        <h2 className="mt-3 text-xl font-semibold leading-7 text-text">
          {arrangement.title}
        </h2>
        {arrangement.note && (
          <p className="mt-2 text-sm leading-6 text-text-muted">{arrangement.note}</p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <DetailMeta label="相关人" value={arrangement.people.join("、") || "未指定"} />
          <DetailMeta label="地点" value={arrangement.location || "未指定"} />
          <DetailMeta label="提醒" value={arrangement.reminder || "未设置"} />
          <DetailMeta label="置信度" value={`${Math.round(arrangement.confidence * 100)}%`} />
        </div>

        <section className="mt-4">
          <h3 className="text-sm font-semibold leading-5 text-text">来源上下文</h3>
          {arrangement.sources.length > 0 ? (
            <div className="mt-2 space-y-2">
              {arrangement.sources.map((source) => (
                <div key={source.id} className="rounded-[10px] bg-bg px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-medium leading-4 text-text">
                      {source.label}
                    </p>
                    {source.sourceConversation && onOpenSourceConversation && (
                      <button
                        type="button"
                        className="shrink-0 text-xs leading-4 text-primary"
                        onClick={() => {
                          onOpenSourceConversation(source.sourceConversation!);
                          onClose();
                        }}
                      >
                        进入对话
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-text-muted">{source.text}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 rounded-[10px] bg-bg px-3 py-2 text-xs leading-5 text-text-muted">
              这是手动创建的安排，暂无外部上下文。
            </p>
          )}
        </section>

        <div className="mt-4 flex gap-2">
          {arrangement.status !== "done" && (
            <button
              type="button"
              className="h-11 flex-1 rounded-full bg-primary text-sm font-medium text-on-primary transition active:scale-[0.98]"
              onClick={() => onSetStatus(arrangement.id, "done")}
            >
              标记完成
            </button>
          )}
          {arrangement.status === "active" && (
            <button
              type="button"
              className="h-11 flex-1 rounded-full bg-bg text-sm font-medium text-text-muted transition active:scale-[0.98]"
              onClick={() => onSetStatus(arrangement.id, "later")}
            >
              以后再说
            </button>
          )}
          {arrangement.status !== "active" && (
            <button
              type="button"
              className="h-11 flex-1 rounded-full bg-bg text-sm font-medium text-text transition active:scale-[0.98]"
              onClick={() => onSetStatus(arrangement.id, "active")}
            >
              重新关注
            </button>
          )}
        </div>
      </div>
    </SheetFrame>
  );
}

function SheetFrame({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-overlay-light"
        onClick={onClose}
        aria-label="关闭"
      />
      <div className="relative max-h-[86%] overflow-y-auto rounded-t-[22px] bg-surface px-4 pb-5 pt-4 shadow-[0_-18px_44px_rgba(0,0,0,0.16)]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold leading-6 text-text">{title}</h2>
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-bg text-text-muted transition active:scale-[0.96]"
            onClick={onClose}
            aria-label="关闭"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function FieldLabel({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium leading-4 text-text-muted">
        {label}
      </span>
      {children}
    </label>
  );
}

function DetailMeta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] bg-bg px-3 py-2">
      <p className="text-[11px] leading-4 text-text-tertiary">{label}</p>
      <p className="mt-0.5 line-clamp-2 text-xs font-medium leading-5 text-text">{value}</p>
    </div>
  );
}

function EmptyArrangementState({ activeTab }: { activeTab: ArrangementTab }) {
  const title =
    activeTab === "active"
      ? "当前没有需要关注的安排"
      : activeTab === "later"
        ? "还没有放到以后再说"
        : "还没有完成记录";
  const description =
    activeTab === "active"
      ? "可以手动创建，也可以让 AI 从快记和对话中识别。"
      : activeTab === "later"
        ? "暂时不想面对的事，可以先轻轻放在这里。"
        : "完成的安排会留作温和的回顾。";

  return (
    <div className="rounded-[12px] bg-surface px-5 py-8 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
        <CheckIcon className="h-5 w-5" />
      </div>
      <p className="mt-3 text-sm font-semibold text-text">{title}</p>
      <p className="mt-1 text-xs leading-5 text-text-muted">{description}</p>
    </div>
  );
}

function StatusPill({ status }: { status: ArrangementStatus }) {
  const label =
    status === "active" ? "关注中" : status === "later" ? "以后再说" : "已完成";
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[10px] font-medium leading-4",
        status === "active"
          ? "bg-primary-soft text-primary"
          : status === "later"
            ? "bg-[rgba(136,136,136,0.12)] text-text-muted"
            : "bg-[rgba(7,193,96,0.12)] text-success"
      )}
    >
      {label}
    </span>
  );
}

function ExecutionPill({ mode }: { mode: ArrangementExecutionMode }) {
  const label =
    mode === "manual" ? "我来完成" : mode === "ai_assisted" ? "AI 可辅助" : "AI 可执行";
  return (
    <span className="rounded-full bg-[rgba(131,99,255,0.1)] px-2 py-0.5 text-[10px] font-medium leading-4 text-vip">
      {label}
    </span>
  );
}

function InfoChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-bg px-2 py-1 text-[11px] leading-4 text-text-muted">
      {children}
    </span>
  );
}

function buildCalendarStrip(arrangements: ArrangementItem[]) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const weekdays = ["日", "一", "二", "三", "四", "五", "六"];

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today.getTime() + index * 24 * 60 * 60 * 1000);
    const start = date.getTime();
    const end = start + 24 * 60 * 60 * 1000;
    const count = arrangements.filter(
      (arrangement) =>
        arrangement.status === "active" &&
        typeof arrangement.dueAt === "number" &&
        arrangement.dueAt >= start &&
        arrangement.dueAt < end
    ).length;

    return {
      key: date.toISOString(),
      weekday: index === 0 ? "今" : weekdays[date.getDay()],
      day: String(date.getDate()),
      count,
    };
  });
}

function sortArrangements(left: ArrangementItem, right: ArrangementItem) {
  const leftDue = left.dueAt ?? Number.MAX_SAFE_INTEGER;
  const rightDue = right.dueAt ?? Number.MAX_SAFE_INTEGER;
  if (leftDue !== rightDue) return leftDue - rightDue;
  return right.updatedAt - left.updatedAt;
}

function formatSourceSummary(arrangement: ArrangementItem) {
  if (arrangement.sources.length === 0) return "手动创建";
  const firstSource = arrangement.sources[0];
  return arrangement.sources.length === 1
    ? firstSource.label
    : `${firstSource.label}等 ${arrangement.sources.length} 条上下文`;
}

function parseManualDueAt(value: string) {
  const normalizedValue = value.trim();
  if (!normalizedValue) return undefined;

  const currentYear = new Date().getFullYear();
  const monthDayMatch = normalizedValue.match(
    /(?:(\d{4})[-/.年])?(\d{1,2})[-/.月](\d{1,2})日?\s*(?:(\d{1,2})[:：点时](\d{1,2})?)?/
  );
  if (monthDayMatch) {
    const [, year, month, day, hour = "9", minute = "0"] = monthDayMatch;
    return new Date(
      Number(year ?? currentYear),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute)
    ).getTime();
  }

  const parsedValue = Date.parse(normalizedValue);
  return Number.isFinite(parsedValue) ? parsedValue : undefined;
}

const executionOptions: Array<{ value: ArrangementExecutionMode; label: string }> = [
  { value: "manual", label: "我来完成" },
  { value: "ai_assisted", label: "AI 可辅助" },
  { value: "ai_complete", label: "AI 可执行" },
];

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function SparkIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z" />
      <path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}
