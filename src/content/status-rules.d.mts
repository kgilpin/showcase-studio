/* Types for status-rules.mjs: what's done and what's left for one showcase. */

export type StepState = "ok" | "warn" | "todo" | "busy";
export type SceneState = "ok" | "warn" | "todo";
export type ShowcaseView = "tiktok" | "screens" | "embed";

export type StatusStep = {
  key: "script" | "built" | "cover" | "exported" | "posted";
  label: string;
  state: StepState;
  /** A few words beside the label: "2 to write", "older than your edits". */
  text: string;
  /** What "done" means, or what's left: "No captions yet on slide 1". */
  tip: string;
};

export type StatusCheck = {
  /** The scene it's about, or "" for the whole video. */
  sceneId: string;
  kind: "captions" | "picture" | "graphic" | "faces" | "warning" | "build" | "length";
  /** "warn": a problem to fix. "todo": work not done yet. */
  level: "warn" | "todo";
  /** The sentence a person reads. */
  message: string;
  /** Where it came from, in words: "validate", "the build", … */
  source: string;
  /** For a missing picture or graphic: where its file goes, in the
   *  showcase's folder. For Claude; the page doesn't show it. */
  file?: string;
  /** What to do, when the page has no button for it: "Ask Claude to draw it." */
  hint?: string;
};

/** A picture or graphic a scene names that has no file yet. */
export type MissingFileFact = {
  kind: "picture" | "graphic";
  key: string;
  message: string;
  file: string;
};

export type ShowcaseStatus = {
  steps: StatusStep[];
  length: { durationMs: number; targetMs: number | null; over: boolean };
  checks: StatusCheck[];
  /** Problems to fix: checks at level "warn". */
  toFix: number;
  /** Work not done yet: checks at level "todo". */
  toDo: number;
  scenes: Record<string, SceneState>;
};

export type ContentFacts = {
  durationMs: number;
  targetMs: number | null;
  lengthWarning: string | null;
  warnings: string[];
  /** The format the showcase is made in (meta.view). */
  view: ShowcaseView;
  /** The cover the format is posted with (youtube43 for embed, else
   *  tiktok), and whether it has a picture or a headline yet. */
  cover: { destination: "youtube43" | "tiktok"; made: boolean };
  scenes: {
    id: string;
    /** 1-based, as the pages number slides. */
    number: number;
    title: string | null;
    captions: number;
    /** A statement slide with a title and a picture: no captions needed. */
    titleCard: boolean;
    warnings: string[];
    missing?: MissingFileFact[];
  }[];
};

/** The server's half (server/showcase-status.mjs). */
export type ServerStatusFacts = {
  media: {
    /** "recording": cut from a recording (meta.source). "voiceover": a
     *  synthesized voice reads the captions (meta.voiceover). */
    kind?: "recording" | "voiceover";
    ok: boolean;
    upToDate: boolean;
    stale?: string[];
    problem?: string;
  } | null;
  building?: boolean;
  exports?: Record<string, { current: boolean; latest: boolean }>;
  posts?: { destination: string; postUrl: string; postedAt: string | null }[];
  faces?: { overlaps: { sceneId: string; message: string }[] } | null;
};

type SceneLike = {
  id: string;
  title?: string | undefined;
  theme?: string | undefined;
  durationMs: number;
  captions: readonly unknown[];
  media?: { kind: string } | undefined;
  warnings?: string[] | undefined;
  missing?: MissingFileFact[] | undefined;
};

export function contentFacts(
  showcase: {
    scenes: readonly SceneLike[];
    targetMs?: number | undefined;
    view?: ShowcaseView | undefined;
    /** cover.yaml as read; undefined before the showcase has a cover. */
    coverDoc?: unknown;
  },
  warnings?: string[],
): ContentFacts;

/** Where you'd deal with a check; null for one about the whole video. */
export function checkHome(check: StatusCheck): { page: "script" | "video"; sceneId: string } | null;

export function showcaseStatus(
  content: ContentFacts,
  server?: Partial<ServerStatusFacts>,
): ShowcaseStatus;

/** How far into the video the first picture should appear, in ms. */
export const FIRST_PICTURE_BY_MS: number;

/** The warnings for slides with nothing to look at, one list per scene. */
export function pictureWarnings(
  scenes: readonly {
    theme: string;
    /** Its media is something other than none. */
    picture: boolean;
    /** How many captions it has. */
    captions: number;
    durationMs: number;
    /** It still has its note: still being planned. */
    planned: boolean;
  }[],
  options?: { view?: ShowcaseView | undefined },
): string[][];

/** How many slides have no picture. A scene with a note counts only when
 *  it's a statement slide. */
export function slidesWithoutPicture(
  scenes: readonly {
    theme?: string | undefined;
    note?: string | undefined;
    media?: { kind: string } | undefined;
  }[],
): number;
