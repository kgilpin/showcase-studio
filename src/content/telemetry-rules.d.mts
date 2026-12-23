/** Type declarations for telemetry-rules.mjs — see that file. */

export type TelemetryKind = "templates" | "diagnostics";

export type EventType =
  | "prompt"
  | "tool_call"
  | "showcase_created"
  | "template_switched"
  | "edit"
  | "snapshot"
  | "share_recorded"
  | "custom_template"
  | "studio_started"
  | "export_finished"
  | "export_failed"
  | "build_failed"
  | "error"
  | "feature_used";

type FieldSpec =
  | { type: "text"; max: number; optional?: boolean }
  | { type: "name" | "names" | "count" | "object" | "showcases"; optional?: boolean }
  | { type: "enum"; values: string[]; optional?: boolean };

export type EventTypeSpec = {
  kind: TelemetryKind;
  from: "hook" | "studio";
  session?: boolean;
  showcase?: boolean;
  data: Record<string, FieldSpec>;
};

/** An event as the outbox holds it, on this computer. */
export type OutboxEvent = {
  id: string;
  at: string;
  type: EventType;
  appVersion: string;
  session?: string;
  showcase?: string;
  data: Record<string, unknown>;
};

/** An event as it is sent and stored. */
export type SentEvent = Omit<OutboxEvent, "showcase"> & {
  kind: TelemetryKind;
  device: string;
  showcaseKey?: string;
};

export const TELEMETRY_KINDS: TelemetryKind[];
export const MAX_BATCH: number;
export const MAX_EVENT_BYTES: number;
export const KEEP_DAYS: Record<TelemetryKind, number>;
export const SNAPSHOT_REASONS: string[];
export const EDIT_SOURCES: string[];
export const STUDIO_MODES: string[];
export const SHARE_PLATFORMS: string[];
export const EVENT_TYPES: Record<EventType, EventTypeSpec>;
export function kindOf(type: string): TelemetryKind | undefined;
export function eventProblem(event: unknown, options?: { form?: "outbox" | "sent" }): string | null;
