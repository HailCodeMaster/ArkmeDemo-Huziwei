import type { RecordSourceConversation } from "@/types/record";

export type ArrangementStatus = "active" | "later" | "done";

export type ArrangementTimeKind = "none" | "soft" | "date" | "datetime";

export type ArrangementExecutionMode = "manual" | "ai_assisted" | "ai_complete";

export type ArrangementSourceKind =
  | "manual"
  | "quick_note"
  | "send_to_self"
  | "conversation"
  | "ai";

export type ArrangementSource = {
  id: string;
  kind: ArrangementSourceKind;
  label: string;
  text: string;
  createdAt: number;
  recordUid?: string;
  sourceConversation?: RecordSourceConversation;
};

export type ArrangementItem = {
  id: string;
  title: string;
  note: string;
  timeLabel: string;
  dueAt?: number;
  timeKind: ArrangementTimeKind;
  people: string[];
  location: string;
  reminder: string;
  status: ArrangementStatus;
  executionMode: ArrangementExecutionMode;
  confidence: number;
  sources: ArrangementSource[];
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  deferredAt?: number;
};

export type ArrangementDraft = {
  id: string;
  title: string;
  note: string;
  timeLabel: string;
  dueAt?: number;
  timeKind: ArrangementTimeKind;
  people: string[];
  location: string;
  reminder: string;
  executionMode: ArrangementExecutionMode;
  confidence: number;
  sources: ArrangementSource[];
  reason: string;
};

export type AiArrangementConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
};

export type AiArrangementRequestResult = {
  drafts: ArrangementDraft[];
  mode: "local" | "remote";
  message: string;
};
