import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Crop,
  ImagePlus,
  Palette,
  Pause,
  Pencil,
  Play,
  ScanLine,
  SkipBack,
  SkipForward,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ShowcaseFrame } from "./ShowcaseFrame";
import { DiagnosticsTray } from "./DiagnosticsTray";
import { cn } from "@/lib/utils";
import { isTypingTarget } from "@/lib/typing-target";
import { commitEdit, useCanEditScenes, useEditShortcuts } from "@/lib/edits";
import { saveFormat } from "@/lib/format";
import { animationRestingMs } from "@/lib/caption-rest";
import { EditableText } from "@/components/studio/EditableText";
import { MediaPicker } from "@/components/studio/MediaPicker";
import { captionTimeline, type Showcase } from "@/content/showcases";
import { nextStep, previousStep, stepWindow, type Moment } from "@/content/caption-step";
import { embedCaptionsSetting } from "@/content/embed-captions";
import { playerView, type PlayerView } from "@/lib/export-kinds.mjs";
import { FIXED_ASPECT, SceneView, TIKTOK_ASPECT } from "./SceneView";
import { EMBED_ASPECT, EmbedSceneView } from "./EmbedSceneView";
import { ProgressRail } from "./ProgressRail";
import { ChecksCard, type CheckFixes } from "./ChecksCard";
import { slideAnchor, useShowcaseStatus } from "@/lib/showcase-status";
import { useNavigate } from "@tanstack/react-router";
import { barButtonClass } from "./bar-button";
import { PictureFitPanel } from "./PictureFitPanel";
import { usesTikTokFit } from "@/content/tiktok-fit";
import { StylePanel } from "@/components/studio/StylePanel";
import { Scrubber } from "./Scrubber";
import { Soundtrack } from "./Soundtrack";
import { useMediaPreload } from "./useMediaPreload";

/** The view this browser last used, for a page with no studio to save
 *  the showcase's own (meta.view). */
const rememberedView = (): PlayerView | null => {
  try {
    return typeof window === "undefined" ? null : playerView(localStorage.getItem("player-view"));
  } catch {
    return null;
  }
};

/** How long a jump keeps placing animations that start late. */
const PLACE_MEDIA_FOR_MS = 1000;

export function ShowcasePlayer({
  showcase,
  initialView,
  initialScene,
}: {
  showcase: Showcase;
  /** The view the page's URL asks for (?view=), which wins over the
   *  showcase's own meta.view. */
  initialView?: PlayerView | undefined;
  /** The scene the page's URL asks for (?scene=<id>). */
  initialScene?: string | undefined;
}) {
  const scenes = showcase.scenes;
  useMediaPreload(scenes);
  /* A change to one showcase updates this page in place
   * (src/lib/live-updates.ts), but a change to the library still reloads
   * it, and that must not lose the viewer's place: the slide AND the view
   * mode are saved in beforeunload — which only fires on real page
   * reloads, never on in-app navigation — and consumed once here, so
   * opening a showcase fresh still starts at the top in TikTok view. The
   * address is saved too, and the place is restored only at the same
   * address: going to a new link (a ?view= or ?scene= Claude opens) is
   * also a full page load, and the link must win over the old place. */
  const [resume] = useState<{ id: string; index?: number; view?: string } | null>(() => {
    if (typeof window === "undefined") return null;
    const saved = sessionStorage.getItem("player-resume");
    if (!saved) return null;
    sessionStorage.removeItem("player-resume");
    try {
      const pos = JSON.parse(saved) as {
        id: string;
        index?: number;
        view?: string;
        at?: string;
      };
      const here = window.location.pathname + window.location.search;
      return pos.id === showcase.id && pos.at === here ? pos : null;
    } catch {
      return null; /* stale value */
    }
  });
  const [index, setIndex] = useState(() => {
    if (resume?.index != null && resume.index > 0 && resume.index < scenes.length) {
      return resume.index;
    }
    const asked = scenes.findIndex((scene) => scene.id === initialScene);
    return asked >= 0 ? asked : 0;
  });
  /* Showcases open paused — play is a choice (space, click, or the
   * button), not an ambush. */
  const [paused, setPaused] = useState(true);
  /* Time into the current scene, as drawn. elapsedRef (below) is the
   * clock's own copy. */
  const [shownMs, setShownMs] = useState(0);
  /* Three exclusive view modes, each previewing an export destination:
   * "tiktok" (TikTok's 9:16 frame, captions overlaid, titles hidden —
   * the default: it's the finished-video look), "screens" (App Screens —
   * the 1320×2868 App Store canvas, titles on the slide, captions
   * beside), and "embed" (the 4:3 canvas for YouTube/desktop, which
   * composes its own captions). The view to open in, first one wins: the
   * place a live reload saved, the URL's ?view=, the showcase's own
   * meta.view (the last one picked: the format menu saves it), the
   * view this browser last used, TikTok. */
  const [view, setView] = useState<PlayerView>(
    () => playerView(resume?.view) ?? initialView ?? showcase.view ?? rememberedView() ?? "tiktok",
  );
  /* Picking a format saves it as meta.view (src/lib/format.ts). */
  const pickView = (next: PlayerView) => {
    setView(next);
    saveFormat(showcase, next, canEdit);
  };
  const canvas = view === "embed" ? "embed" : view === "tiktok" ? "tiktok" : "portrait";
  /* TikTok view: shade where TikTok's own interface will sit. A viewer
   * preference, remembered in this browser only. */
  const [safeArea, setSafeArea] = useState(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem("tiktok-safe-area") === "1";
    } catch {
      return false;
    }
  });
  const toggleSafeArea = () =>
    setSafeArea((on) => {
      try {
        localStorage.setItem("tiktok-safe-area", on ? "0" : "1");
      } catch {
        /* storage unavailable — the switch still works for this page */
      }
      return !on;
    });
  /* Overlay captions on the 4:3 canvas: showcase.yaml's embedCaptions, or
   * the voiceover-based default. The Style panel's "In the 4:3 video"
   * writes it. */
  const embedCaptions = embedCaptionsSetting(showcase);
  const presentation = view === "tiktok" ? "video" : "screens";
  const scene = scenes[index] ?? scenes[0]!;

  /* Studio editing: pause to edit. While paused in the App Screens view,
   * the slide's title is click-to-edit and the media area opens the asset
   * picker; edits apply to the model in place (no reload, no flash) while
   * the shell writes them into showcase.yaml. Cmd/Ctrl+Z undoes. */
  const canEdit = useCanEditScenes();
  useEditShortcuts(showcase.id);
  const editing = canEdit && paused && view === "screens";
  const [picker, setPicker] = useState(false);
  /* What's done and what's left (src/lib/showcase-status.ts): the
   * marks on the frame's rail, the dots on the scene rail and the Checks card. */
  const status = useShowcaseStatus(showcase);
  const navigate = useNavigate();
  const checkFixes: CheckFixes = {
    picture: {
      label: "Change picture…",
      run: () => {
        setPaused(true);
        setPicker(true);
      },
    },
    captions: {
      label: "Write them in Script",
      run: () =>
        void navigate({
          to: "/showcase/$showcaseId/script",
          params: { showcaseId: showcase.id },
          hash: slideAnchor(scene.id),
        }),
    },
  };
  /* The edit menu (✎ ▾): Change picture… opens the media picker; Picture
   * fit (TikTok view, a picture that fills the frame) and Style open
   * popovers over the stage. Opening one pauses; playing closes it. */
  const [fitOpen, setFitOpen] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const scenePicture = scene.media.kind === "image" || scene.media.kind === "video";
  const sceneFit = view === "tiktok" && usesTikTokFit(scene);
  useEffect(() => {
    if (paused) return;
    setFitOpen(false);
    setStyleOpen(false);
  }, [paused]);

  /* Time into the current scene: the clock below advances it, and the
   * scrubber (seek) and every jump (goTo) set it. */
  const elapsedRef = useRef(0);
  /* The stage's media — videos and CSS animations (motion, overlays,
   * diagrams) — runs on its own clock from when the scene mounted, so a
   * jump moves those to the new moment too. */
  const stageRef = useRef<HTMLDivElement | null>(null);
  const placingRef = useRef(0);
  /* The caption a paused step landed on, until play or another jump. The
   * clock is at its start, and the picture shows its parts already there
   * (src/lib/caption-rest.ts). */
  const restRef = useRef<{ startMs: number; endMs: number } | null>(null);
  const placeMedia = useCallback(() => {
    const root = stageRef.current;
    if (!root) return;
    for (const video of root.querySelectorAll("video")) {
      const place = () => {
        /* A clip with media.speed covers more of itself per second. */
        const seconds = (elapsedRef.current / 1000) * (video.playbackRate || 1);
        video.currentTime = video.duration ? seconds % video.duration : seconds;
      };
      if (video.readyState >= 1) place();
      else video.addEventListener("loadedmetadata", place, { once: true });
    }
    /* A scene that just mounted doesn't have all its animations yet: a
     * graphic loads first, and those inside a size container start at a
     * later paint. So keep looking for a while after the graphic is there,
     * and place each new one once. */
    cancelAnimationFrame(placingRef.current);
    const placed = new WeakSet<Animation>();
    let loadedAt = performance.now();
    const placeAnimations = () => {
      for (const animation of root.getAnimations({ subtree: true })) {
        if (placed.has(animation)) continue;
        placed.add(animation);
        /* A caption's fade-in starts with the caption, not the scene. */
        const target = (animation.effect as KeyframeEffect | null)?.target;
        if (target?.closest(".caption-fade")) continue;
        animation.currentTime = restRef.current
          ? animationRestingMs(animation, restRef.current)
          : elapsedRef.current;
      }
      if (root.querySelector("[data-graphic-loading]")) loadedAt = performance.now();
      if (performance.now() - loadedAt < PLACE_MEDIA_FOR_MS) {
        placingRef.current = requestAnimationFrame(placeAnimations);
      }
    };
    placeAnimations();
  }, []);
  useEffect(() => () => cancelAnimationFrame(placingRef.current), []);

  /* Jumps to a moment, playing or paused as before. `rest`: the caption
   * whose parts the picture shows. */
  const goTo = useCallback(
    ({ index: next, atMs: ms }: Moment, rest: typeof restRef.current = null) => {
      elapsedRef.current = ms;
      restRef.current = rest;
      setShownMs(ms);
      setIndex(next);
      /* Another scene's media is placed once it has mounted, below. */
      if (next === index) placeMedia();
    },
    [index, placeMedia],
  );
  const go = useCallback((next: number) => goTo({ index: next, atMs: 0 }), [goTo]);
  /* A scene's media starts at 0 by itself, so only a scene entered
   * partway through, or by a paused step, needs placing. Another format
   * draws the scene afresh, so it needs placing too. */
  useEffect(() => {
    if (elapsedRef.current > 100 || restRef.current) placeMedia();
  }, [scene.id, canvas, placeMedia]);
  /* Play starts from the caption's start, so its parts appear again. */
  useLayoutEffect(() => {
    if (paused || !restRef.current) return;
    restRef.current = null;
    placeMedia();
  }, [paused, placeMedia]);

  /* Playback moves by scene, when a scene's time runs out. Past the last
   * one: around again, or stop. */
  const advance = useCallback(() => {
    if (index + 1 < scenes.length) go(index + 1);
    else if (showcase.loop) go(0);
    else setPaused(true);
  }, [index, go, scenes.length, showcase.loop]);

  /* The Back and Forward buttons and the arrow keys move by caption.
   * While paused, the picture shows the caption's parts. */
  const stepTo = useCallback(
    (to: Moment) => goTo(to, paused ? stepWindow(scenes[to.index]!, to.atMs) : null),
    [goTo, paused, scenes],
  );
  const stepForward = useCallback(() => {
    const next = nextStep(scenes, { index, atMs: elapsedRef.current });
    if (next) stepTo(next);
    else if (showcase.loop) stepTo({ index: 0, atMs: 0 });
    else setPaused(true);
  }, [scenes, index, stepTo, showcase.loop]);
  const stepBack = useCallback(
    () => stepTo(previousStep(scenes, { index, atMs: elapsedRef.current })),
    [scenes, index, stepTo],
  );

  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const advanceRef = useRef(advance);
  advanceRef.current = advance;
  const indexRef = useRef(index);
  indexRef.current = index;
  const viewRef = useRef(view);
  viewRef.current = view;

  useEffect(() => {
    const save = () =>
      sessionStorage.setItem(
        "player-resume",
        JSON.stringify({
          id: showcase.id,
          index: indexRef.current,
          view: viewRef.current,
          at: window.location.pathname + window.location.search,
        }),
      );
    window.addEventListener("beforeunload", save);
    return () => window.removeEventListener("beforeunload", save);
  }, [showcase.id]);

  const seek = useCallback(
    (ms: number) => {
      /* Scrubbing stops the show where it lands. */
      setPaused(true);
      goTo({ index, atMs: Math.min(Math.max(0, ms), scene.durationMs) });
    },
    [goTo, index, scene.durationMs],
  );

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const delta = now - last;
      last = now;
      if (!pausedRef.current) {
        elapsedRef.current = Math.min(elapsedRef.current + delta, scene.durationMs);
        setShownMs(elapsedRef.current);
        /* The clock keeps ticking after the last scene, so Back and the
         * scrubber still work from there. */
        if (elapsedRef.current >= scene.durationMs) advanceRef.current();
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [index, scene.durationMs]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      /* While the media picker is open the scene must not move — a
       * thumbnail click writes to the scene it was opened for. */
      if (picker || isTypingTarget(e)) return;
      if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
      if (e.key === "ArrowRight") stepForward();
      if (e.key === "ArrowLeft") stepBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stepForward, stepBack, picker]);

  const elapsedMs = Math.min(shownMs, scene.durationMs);
  /* The scrubber's moment, from the start of the showcase. */
  const atMs = scenes.slice(0, index).reduce((sum, s) => sum + s.durationMs, 0) + elapsedMs;
  /* One timeline pass gives both the caption on screen and its index —
   * the transcript column edits that same line in place while paused
   * (the /script page lists and edits all of them). Deriving both from
   * the same entry keeps the displayed text and the edited YAML line in
   * lockstep. */
  const timeline = captionTimeline(scene);
  const captionIndex = (() => {
    const active = timeline.findIndex((entry) => elapsedMs < entry.endMs);
    return active >= 0 ? active : timeline.length - 1;
  })();
  const caption = captionIndex >= 0 ? timeline[captionIndex] : undefined;
  const captionText = caption?.text ?? scene.body;

  return (
    <ShowcaseFrame
      showcaseId={showcase.id}
      title={showcase.title}
      current="player"
      fill
      status={status}
      onStatusScene={(sceneId) => {
        const at = scenes.findIndex((s) => s.id === sceneId);
        if (at >= 0) {
          setPaused(true);
          go(at);
        }
      }}
      /* The format and Export are in the top bar on every page; here
       * they follow the player's view, and Export can save this frame. */
      format={{ view, onView: pickView, atMs, safeArea }}
      /* Stage clicks don't touch playback — pausing is as explicit as
       * playing (the pause button or space), so stray clicks while the
       * show runs can't stop it. */
      className="relative flex flex-col select-none overflow-hidden"
    >
      <div
        ref={stageRef}
        className={cn(
          "flex min-h-0 flex-1 flex-col items-center justify-center px-3 pt-4 sm:flex-row sm:gap-4 md:gap-5",
          /* The 4:3 frame sizes itself from this box (cqw, cqh). */
          canvas === "embed" && "[container-type:size]",
        )}
      >
        {canvas === "embed" ? (
          /* The embed canvas composes its own captions, so no transcript
           * column — the scene identity sits in a strip above the frame.
           * The frame is as wide as the stage allows: the stage's whole
           * width, or its height (less the strip) times 4/3, whichever is
           * smaller, so a narrow pane shrinks it instead of cutting off
           * its sides. Its height follows from aspect-ratio. */
          <div
            className="flex min-h-0 flex-col justify-center"
            style={{ width: "min(100cqw, calc((100cqh - 1.75rem) * 4 / 3))" }}
          >
            {/* The strip takes the frame's width and never sets it
             * (w-0 min-w-full): a long warning would otherwise widen the
             * column, and the frame with it. It stays one line; each
             * warning is cut short, with the whole of it as its tooltip. */}
            <div className="flex h-7 w-0 min-w-full shrink-0 items-baseline gap-4 overflow-hidden whitespace-nowrap px-1">
              {scene.eyebrow && (
                <p className="shrink-0 text-xs uppercase tracking-[0.42em] text-primary">
                  {scene.eyebrow}
                </p>
              )}
              <p className="shrink-0 text-xs text-support" title={`${scene.id} in showcase.yaml`}>
                Scene {index + 1} of {scenes.length}
              </p>
              {scene.warnings?.map((warning, i) => (
                <p key={i} title={warning} className="min-w-0 truncate text-xs text-amber-400/90">
                  ⚠ {warning}
                </p>
              ))}
            </div>
            <div
              className="relative w-full overflow-hidden rounded-xl border border-border"
              style={{ aspectRatio: EMBED_ASPECT }}
            >
              <EmbedSceneView
                key={scene.id}
                scene={scene}
                paused={paused}
                elapsedMs={elapsedMs}
                captions={embedCaptions.shown}
              />
            </div>
          </div>
        ) : (
          <>
            <div
              className="relative h-full min-h-0 shrink-0"
              style={{ aspectRatio: canvas === "tiktok" ? TIKTOK_ASPECT : FIXED_ASPECT }}
            >
              <SceneView
                key={scene.id}
                scene={scene}
                paused={paused}
                elapsedMs={elapsedMs}
                canvas={canvas === "tiktok" ? "tiktok" : "portrait"}
                safeArea={canvas === "tiktok" && safeArea}
                /* The transcript column always shows the caption; the toggle
                 * only decides whether it ALSO overlays the media. */
                hideCaption={presentation === "screens"}
                hideTitle={presentation === "video"}
                onEditTitle={
                  editing && scene.theme !== "footage"
                    ? (value) => void commitEdit(showcase.id, scene.id, { field: "title", value })
                    : undefined
                }
                onPickMedia={
                  editing && (scene.media.kind === "image" || scene.media.kind === "video")
                    ? () => setPicker(true)
                    : undefined
                }
              />
              {/* TikTok view: shade where TikTok's own interface will sit
               * (never in exports). It sits on the stage because it's
               * drawn on the picture. */}
              {canvas === "tiktok" && (
                <button
                  type="button"
                  aria-pressed={safeArea}
                  aria-label="TikTok safe area"
                  title={
                    safeArea
                      ? "Hide the TikTok safe area"
                      : "Show the TikTok safe area: where TikTok's tabs, buttons and description will cover the video"
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSafeArea();
                  }}
                  className="absolute right-5 top-5 z-30 rounded-full border border-border bg-background/70 p-1.5 text-foreground/70 backdrop-blur transition-colors hover:text-foreground aria-pressed:border-primary/60 aria-pressed:bg-primary/25 aria-pressed:text-foreground"
                >
                  <ScanLine className="size-4" />
                </button>
              )}
            </div>
            <div className="hidden shrink-0 flex-col self-stretch py-8 sm:flex sm:w-56 md:w-60 lg:w-64">
              {/* Scene identity, pinned to the top: how to refer to this
               * scene in conversation ("scene 3"), with its YAML id as the
               * tooltip. The title shows here only where the stage hides
               * it (the TikTok view); elsewhere the slide displays it. */}
              <div className="shrink-0">
                {scene.eyebrow && (
                  <p className="text-xs uppercase tracking-[0.42em] text-primary">
                    {scene.eyebrow}
                  </p>
                )}
                <p className="mt-2 text-xs text-support" title={`${scene.id} in showcase.yaml`}>
                  Scene {index + 1} of {scenes.length}
                </p>
                {presentation === "video" && scene.title && !sameText(scene.title, captionText) && (
                  <p className="mt-2 font-display text-2xl leading-snug tracking-tight text-foreground">
                    {scene.title}
                  </p>
                )}
              </div>
              <div className="flex flex-1 flex-col justify-center gap-4">
                {captionText && (
                  <p
                    key={captionText}
                    className="caption-fade text-left text-lg leading-snug text-muted-foreground md:text-xl"
                  >
                    {canEdit && paused && captionIndex >= 0 ? (
                      <EditableText
                        value={captionText}
                        onCommit={(value) =>
                          void commitEdit(showcase.id, scene.id, {
                            field: "caption",
                            captionIndex,
                            value,
                          })
                        }
                        label="Click to edit this caption"
                      />
                    ) : (
                      captionText
                    )}
                  </p>
                )}
                {status ? (
                  <ChecksCard
                    status={status}
                    sceneId={scene.id}
                    sceneNumber={index + 1}
                    fixes={checkFixes}
                  />
                ) : (
                  scene.warnings && (
                    <ul className="space-y-1.5 text-xs leading-relaxed text-amber-400/90">
                      {scene.warnings.map((warning, i) => (
                        <li key={i}>⚠ {warning}</li>
                      ))}
                    </ul>
                  )
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Under the stage, one row: playback, the scrubber, and the edit
       * menu (✎ ▾), whose panels open over the stage. Then the scene rail. The top bar has
       * the format and Export; there's no bar of buttons at the bottom. */}
      <div
        className="z-20 mx-auto flex w-full max-w-3xl shrink-0 items-center gap-2 px-3 pt-4 sm:gap-3 sm:px-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center gap-1.5">
          <Control label="Previous caption" onClick={stepBack}>
            <SkipBack className="size-4" />
          </Control>
          <Control label={paused ? "Play" : "Pause"} onClick={() => setPaused((p) => !p)} primary>
            {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
          </Control>
          <Control label="Next caption" onClick={stepForward}>
            <SkipForward className="size-4" />
          </Control>
        </div>
        <Scrubber
          className="flex-1"
          positionMs={elapsedMs}
          durationMs={scene.durationMs}
          onSeek={seek}
        />
        {showcase.soundtrack && (
          <Soundtrack paused={paused} soundtrack={showcase.soundtrack} timelineMs={atMs} />
        )}
        {canEdit && (
          <StylePanel showcase={showcase} open={styleOpen} onOpenChange={setStyleOpen}>
            {/* Each panel anchors to an element of its own: a panel
             * component has none to lend, so nesting one inside the
             * other directly left Style with nothing to measure, drawn
             * off-screen. */}
            <span className="inline-flex shrink-0">
              <PictureFitPanel
                showcase={showcase}
                scene={scene}
                sceneNumber={index + 1}
                open={fitOpen && sceneFit}
                onOpenChange={setFitOpen}
              >
                <span className="inline-flex shrink-0">
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="Edit"
                        title="Change this scene's picture, or the whole video's style"
                        className={cn(
                          barButtonClass,
                          "gap-1 px-3",
                          (fitOpen || styleOpen) &&
                            "border-primary/60 bg-primary/15 text-foreground",
                        )}
                      >
                        <Pencil className="size-4" />
                        <ChevronDown className="size-3 opacity-70" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      side="top"
                      align="end"
                      className="w-72"
                      onKeyDown={(e) => e.stopPropagation()}
                      /* Focus going back to the button would close the Style
                       * popover the item just opened. */
                      onCloseAutoFocus={(e) => e.preventDefault()}
                    >
                      <MenuEntry
                        icon={<ImagePlus className="size-4" />}
                        label="Change picture…"
                        note={
                          scenePicture
                            ? `Scene ${index + 1}'s screenshot or clip`
                            : `Scene ${index + 1} has no picture`
                        }
                        disabled={!scenePicture}
                        onSelect={() => {
                          setPaused(true);
                          setFitOpen(false);
                          setStyleOpen(false);
                          setPicker(true);
                        }}
                      />
                      {sceneFit && (
                        <MenuEntry
                          icon={<Crop className="size-4" />}
                          label="Picture fit"
                          note={`How scene ${index + 1}'s picture fills the frame`}
                          onSelect={() => {
                            setPaused(true);
                            setStyleOpen(false);
                            setFitOpen(true);
                          }}
                        />
                      )}
                      <MenuEntry
                        icon={<Palette className="size-4" />}
                        label="Style"
                        note="Captions and colors, for the whole video"
                        onSelect={() => {
                          setPaused(true);
                          setFitOpen(false);
                          setStyleOpen(true);
                        }}
                      />
                    </DropdownMenuContent>
                  </DropdownMenu>
                </span>
              </PictureFitPanel>
            </span>
          </StylePanel>
        )}
      </div>
      <div
        className="z-20 flex shrink-0 flex-col items-center px-6 pb-6 pt-5 sm:px-10"
        onClick={(e) => e.stopPropagation()}
      >
        <ProgressRail
          scenes={scenes}
          index={index}
          progress={elapsedMs / scene.durationMs}
          targetMs={showcase.targetMs}
          targetWhy={
            typeof showcase.template === "string" && showcase.template !== "other"
              ? `The target came with the ${showcase.template} template, when the showcase was made`
              : undefined
          }
          states={
            status
              ? scenes.map((s) => {
                  const own = status.checks.filter((check) => check.sceneId === s.id);
                  return {
                    state: status.scenes[s.id] ?? "ok",
                    why: own.map((check) => check.message).join(" ") || "Nothing to fix",
                  };
                })
              : undefined
          }
          onSelect={(i) => go(i)}
        />
      </div>
      {picker && <MediaPicker showcase={showcase} scene={scene} onClose={() => setPicker(false)} />}
      <DiagnosticsTray />
    </ShowcaseFrame>
  );
}

/** Two texts that read the same: a statement slide's title is often its
 *  caption too, and the panel shouldn't say it twice. */
function sameText(a: string, b: string | undefined) {
  const plain = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
  return b != null && plain(a) === plain(b);
}

/** One item in the edit menu: an icon, its name, and a line saying what
 *  it changes. */
function MenuEntry({
  icon,
  label,
  note,
  disabled = false,
  onSelect,
}: {
  icon: React.ReactNode;
  label: string;
  note: string;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <DropdownMenuItem disabled={disabled} onSelect={onSelect} className="items-start gap-3 py-2">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <span className="flex flex-col">
        <span>{label}</span>
        <span className="text-xs text-muted-foreground">{note}</span>
      </span>
    </DropdownMenuItem>
  );
}

function Control({
  label,
  onClick,
  children,
  primary = false,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  /** Filled primary marks the transport's main action (play/pause);
   *  the quiet outline is for the secondary controls around it. */
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "rounded-full p-2.5 transition-colors",
        primary
          ? "border border-transparent bg-primary text-primary-foreground hover:bg-primary/85"
          : "border border-border bg-card/60 text-foreground/70 hover:bg-secondary hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
