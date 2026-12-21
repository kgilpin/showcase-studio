/* The parts a TSX graphic can import to draw screens and steps:
 *
 *   import { Device, Steps, Step, Mark, Pointer, Picture } from "studio";
 *
 *   <Steps>                                      ┌──────┐     ┌──────┐
 *     <Step label="Ask">                         │      │ ──► │      │
 *       <Device kind="phone" picture="shot-ask"/>│      │     │      │
 *     </Step>                                    └──────┘     └──────┘
 *     <Step label="Wrong answer" appearAt="oops">   Ask     Wrong answer
 *       <Mark kind="wrong"><Device kind="phone">…</Device></Mark>
 *     </Step>
 *   </Steps>
 *
 * | Part    | What it draws                                                  |
 * | ------- | -------------------------------------------------------------- |
 * | Device  | a phone, browser window or terminal; its screen is a size      |
 * |         | container, so cqw and cqh inside are the screen's own size     |
 * | Steps   | a row or column of Step items, with an arrow between each pair |
 * | Step    | one item of Steps, with a label under it                       |
 * | Mark    | a tag (wrong, changed, before, now) and an outline of its colour|
 * | Pointer | a ring, or a ring that pulses, round the control that was used |
 * | Picture | an asset from the showcase's assets/, or a URL, filling its box|
 *
 * Every part takes appearAt: the id of the caption it appears with. It
 * fades in at var(--caption-<id>-start), the same CSS variable a graphic
 * would use by hand, so the player, the paused player and the
 * frame-by-frame export all time it the same way. Its resting state is
 * the part fully shown, as the guide asks of every graphic.
 *
 * The parts are plain and take their colours, font and corner radius
 * from the theme's CSS variables. Their CSS is graphics-kit.css.
 *
 * How a graphic reaches this module:
 *   - a graphic built into the app (showcases/*\/graphics, bundled by
 *     Vite): vite.config.ts aliases "studio" to this file, and
 *     tsconfig.json's paths give it these types;
 *   - a graphic in a library folder (compiled by the studio server):
 *     "studio" is in GRAPHIC_MODULES (graphic-imports-rules.mjs), the
 *     bundler leaves it as require("studio"), and the page's graphics
 *     runtime answers with this module (graphics-runtime.tsx).
 * A Picture's asset key becomes a URL through graphic-assets.ts, which
 * the loader (showcases.ts) puts round every graphic it resolves.
 */
import {
  Children,
  isValidElement,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react";
import { appearStyle, partClass } from "./appear";
import { useAssetUrl } from "./graphic-assets";
import "./graphics-kit.css";

type PartProps = {
  /** The caption id this part appears with. */
  appearAt?: string | undefined;
  className?: string | undefined;
  style?: CSSProperties | undefined;
};

/* ------------------------------------------------------------------
 * Pictures
 * ------------------------------------------------------------------ */

type PictureSource = {
  /** An asset key: a file name in the showcase's assets/, without its
   *  extension. */
  picture?: string | undefined;
  /** Or a URL. */
  src?: string | undefined;
  /** What the picture shows, for screen readers. */
  alt?: string | undefined;
  /** cover (the default) fills the box and crops; contain shows it whole. */
  fit?: "cover" | "contain" | undefined;
};

export type PictureProps = PartProps & PictureSource;

/** A picture filling its box: an asset by key, or a URL. A key with no
 *  file yet draws a stand-in that names it. */
export function Picture({ picture, src, alt, fit, appearAt, className, style }: PictureProps) {
  const assetUrl = useAssetUrl();
  const url = src ?? (picture ? assetUrl(picture) : undefined);
  const classes = partClass("studio-picture", appearAt, className);
  if (!url) {
    return (
      <span
        className={`${classes} studio-picture-missing`}
        style={{ ...appearStyle(appearAt), ...style }}
        role="img"
        aria-label={alt ?? picture}
      >
        {picture ? `Picture "${picture}" isn't in assets/ yet` : "No picture"}
      </span>
    );
  }
  return (
    <img
      src={url}
      alt={alt ?? ""}
      className={classes}
      style={{ objectFit: fit ?? "cover", ...appearStyle(appearAt), ...style }}
    />
  );
}

/** The picture a part was given, or its drawn content. */
function slot(props: PictureSource & { children?: ReactNode }) {
  if (props.picture !== undefined || props.src !== undefined) {
    return <Picture picture={props.picture} src={props.src} alt={props.alt} fit={props.fit} />;
  }
  return props.children;
}

/* ------------------------------------------------------------------
 * Mark
 * ------------------------------------------------------------------ */

export type MarkKind = "wrong" | "changed" | "before" | "now";

const MARK_LABELS: Record<MarkKind, string> = {
  wrong: "Wrong",
  changed: "Changed",
  before: "Before",
  now: "Now",
};

/** A mark's outline and tag, drawn over the box it's placed in. */
function MarkLayer({
  kind,
  label,
  appearAt,
}: {
  kind: MarkKind;
  label?: string | undefined;
  appearAt?: string | undefined;
}) {
  const style = appearStyle(appearAt);
  const appear = appearAt ? " studio-appear" : "";
  return (
    <>
      <span className={`studio-mark-outline${appear}`} style={style} aria-hidden="true" />
      <span className={`studio-mark-tag${appear}`} style={style}>
        {label ?? MARK_LABELS[kind]}
      </span>
    </>
  );
}

export type MarkProps = PartProps & {
  kind: MarkKind;
  /** The tag's words. Defaults to Wrong, Changed, Before or Now. */
  label?: string | undefined;
  children?: ReactNode;
};

/** A tag on an item, with the item's outline in the tag's colour:
 *  wrong (the theme's destructive colour), changed (accent), before
 *  (muted, dashed) or now (primary). Round a Device it marks the
 *  device's own frame; round anything else, a box that fits it. */
export function Mark({ kind, label, appearAt, className, style, children }: MarkProps) {
  const only = Children.toArray(children);
  const child = only.length === 1 ? only[0] : undefined;
  if (isValidElement(child) && child.type === Device) {
    const device = child as ReactElement<DeviceProps>;
    /* The Mark's own class and style go on the Device, after its own. */
    return (
      <Device
        {...device.props}
        className={[device.props.className, className].filter(Boolean).join(" ") || undefined}
        style={style || device.props.style ? { ...device.props.style, ...style } : undefined}
        mark={{ kind, label, appearAt }}
      >
        {device.props.children}
      </Device>
    );
  }
  return (
    <div
      className={["studio-mark", className].filter(Boolean).join(" ")}
      data-mark={kind}
      style={style}
    >
      {children}
      <MarkLayer kind={kind} label={label} appearAt={appearAt} />
    </div>
  );
}

/* ------------------------------------------------------------------
 * Device
 * ------------------------------------------------------------------ */

export type DeviceKind = "phone" | "browser" | "terminal";

/** Width over height of each device's frame. */
const DEVICE_RATIO: Record<DeviceKind, number> = {
  phone: 9 / 19.5,
  browser: 16 / 10,
  terminal: 16 / 10,
};

export type DeviceProps = PartProps &
  PictureSource & {
    kind?: DeviceKind | undefined;
    /** The browser's address or the terminal's title. */
    title?: string | undefined;
    /** Width over height of the frame, to change the device's shape. */
    ratio?: number | undefined;
    /** A mark on the device's frame. <Mark> round a Device sets this. */
    mark?:
      | MarkKind
      | { kind: MarkKind; label?: string | undefined; appearAt?: string | undefined }
      | undefined;
    /** What's on the screen, when there's no picture. */
    children?: ReactNode;
  };

/** A phone, browser window or terminal, as large as fits its box and
 *  centred in it. The screen holds a picture or drawn content, and is a
 *  size container: size what's drawn on it in cqw and cqh. */
export function Device({
  kind = "phone",
  title,
  ratio,
  mark,
  appearAt,
  className,
  style,
  ...content
}: DeviceProps) {
  const shape = ratio ?? DEVICE_RATIO[kind];
  const marked = typeof mark === "string" ? { kind: mark } : mark;
  return (
    <div
      className={partClass("studio-device", appearAt, className)}
      data-device={kind}
      style={{ ...appearStyle(appearAt), ...style }}
    >
      <div
        className="studio-device-frame"
        data-mark={marked?.kind}
        style={{ ["--studio-ratio" as string]: String(shape) }}
      >
        {kind !== "phone" && (
          <div className="studio-device-bar">
            <span className="studio-device-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            {title !== undefined && <span className="studio-device-title">{title}</span>}
          </div>
        )}
        <div className="studio-device-screen">{slot(content)}</div>
        {marked && <MarkLayer {...marked} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------
 * Steps
 * ------------------------------------------------------------------ */

export type StepProps = PartProps &
  PictureSource & {
    /** The words under the item. */
    label?: ReactNode;
    /** The item: a Device, a Mark, or anything else. */
    children?: ReactNode;
  };

/** One item of Steps: a box for the item, which is a size container,
 *  and a label under it. */
export function Step({ label, appearAt, className, style, ...content }: StepProps) {
  return (
    <div
      className={partClass("studio-step", appearAt, className)}
      style={{ ...appearStyle(appearAt), ...style }}
    >
      <div className="studio-step-item">{slot(content)}</div>
      {label !== undefined && <div className="studio-step-label">{label}</div>}
    </div>
  );
}

export type StepsProps = PartProps & {
  /** row (the default) goes left to right; column goes top to bottom. */
  direction?: "row" | "column" | undefined;
  /** Step elements. Anything else is drawn as a step with no label. */
  children?: ReactNode;
};

function Arrow({ appearAt }: { appearAt?: string | undefined }) {
  return (
    <div
      className={partClass("studio-steps-arrow", appearAt)}
      style={appearStyle(appearAt)}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24">
        <path d="M3 12h16M13 6l6 6-6 6" />
      </svg>
    </div>
  );
}

/** A row or column of items with an arrow between each pair. An arrow
 *  appears with the step it points to. Steps fills its box, and is a size
 *  container. */
export function Steps({ direction = "row", appearAt, className, style, children }: StepsProps) {
  const items = Children.toArray(children);
  return (
    <div
      className={partClass("studio-steps", appearAt, className)}
      data-direction={direction}
      style={{ ...appearStyle(appearAt), ...style }}
    >
      {items.flatMap((child, i) => {
        const step =
          isValidElement(child) && child.type === Step ? child : <Step key={i}>{child}</Step>;
        const stepAppears = (step as ReactElement<StepProps>).props.appearAt;
        return i === 0 ? [step] : [<Arrow key={`arrow-${i}`} appearAt={stepAppears} />, step];
      })}
    </div>
  );
}

/* ------------------------------------------------------------------
 * Pointer
 * ------------------------------------------------------------------ */

export type PointerProps = PartProps & {
  /** ring (the default) is a still ring; pulse adds a ring that grows
   *  and fades, over and over. */
  kind?: "ring" | "pulse" | undefined;
  /** Where the centre is, from the left and the top of the nearest
   *  positioned box, such as a Device's screen: "72%" or "120px". Not
   *  used when the Pointer wraps the control. */
  x?: string | undefined;
  y?: string | undefined;
  /** The ring's width, for a Pointer placed by x and y. Default 14cqmin. */
  size?: string | undefined;
  /** The control to ring. Without it, the ring is placed by x and y. */
  children?: ReactNode;
};

/** A ring round the control the user pressed. Wrap the control, or place
 *  the ring with x and y. */
export function Pointer({
  kind = "ring",
  x,
  y,
  size,
  appearAt,
  className,
  style,
  children,
}: PointerProps) {
  const rings = (
    <>
      <span className="studio-pointer-ring" aria-hidden="true" />
      {kind === "pulse" && (
        <span
          className="studio-pointer-pulse"
          style={appearAt ? appearStyle(appearAt, "0.3s") : { animationDelay: "0.3s" }}
          aria-hidden="true"
        />
      )}
    </>
  );
  if (children !== undefined) {
    return (
      <span
        className={partClass("studio-pointer", appearAt, className)}
        data-wraps=""
        style={{ ...appearStyle(appearAt), ...style }}
      >
        {children}
        {rings}
      </span>
    );
  }
  return (
    <span
      className={partClass("studio-pointer", appearAt, className)}
      style={{
        left: x ?? "50%",
        top: y ?? "50%",
        width: size ?? "14cqmin",
        ...appearStyle(appearAt),
        ...style,
      }}
    >
      {rings}
    </span>
  );
}
