/* The site's text, from content/*.yaml: one file per page, and shared.yaml
 * for what every page shares. The yaml plugin in vite.config.ts turns each
 * import into the file's data at build time; the types here say what each
 * file holds, and the pages read these constants, never the files.
 *
 * Text may carry the inline tags that src/markup.ts lists. */
import download from "../content/download.yaml";
import faq from "../content/faq.yaml";
import features from "../content/features.yaml";
import home from "../content/home.yaml";
import pricing from "../content/pricing.yaml";
import site from "../content/shared.yaml";
import videos from "../content/videos.yaml";
import compare from "../content/compare.yaml";
import privacy from "../content/privacy.yaml";

export const ORIGIN = "https://showcasestudio.dev";

/* A page's name and description, for the browser tab, search results and
 * shared links. */
export type Head = { title: string; description: string };

export type Page = "features" | "videos" | "faq" | "pricing" | "download";

export type SiteContent = {
  head: Head & { social_description: string };
  brand: { name: string; mark: string };
  nav: Record<Page, string> & { manage: string; compare: string; privacy: string };
  links: { github: string; youtube: string };
  try: { title: string; lede: string; button: string };
  install: {
    plugin: { pill: string; title: string; intro: string; commands: string; then: string };
    app: {
      title: string;
      steps: { art: InstallArt; lead: string; text: string }[];
      mac: string;
      windows: string;
      checksums: string;
    };
  };
  not_found: { head: Head; title: string; lede: string };
};

/* The picture beside each desktop-app install step (InstallOptions.tsx). */
export type InstallArt = "download" | "open" | "chat";

/* A window with a title bar and preformatted text (components/Window.tsx):
 * <dir>, <note>, <sha> and <pin>n</pin> in the text. */
export type WindowArt = { type: "window"; title: string; label: string; text: string };

export type HomeArt =
  | WindowArt
  | { type: "chat"; you: string; tool: string; claude: string; frame: { src: string; alt: string } }
  | {
      type: "timeline";
      label: string;
      scenes: { src: string; kind: "Screenshot" | "Clip"; caption: string }[];
      voice: string;
    }
  | { type: "image"; src: string; alt: string; width: number; height: number }
  | { type: "destinations" };

export type HomeContent = {
  hero: {
    eyebrow: string;
    headline: string[][];
    lede: string;
    button: string;
    video: { label: string; caption: string; date: string; length: string };
  };
  features: { title: string; text: string[]; art: HomeArt }[];
  more: string;
  download: { title: string };
};

export type StageArt =
  | WindowArt
  | { type: "fit"; label: string }
  | { type: "graphics"; label: string; you: string; tool: string; mark: string }
  | { type: "voice"; label: string; caption: string; lit: string; take: string; ai: string }
  | {
      type: "social";
      label: string;
      caption: string;
      styles: string[];
      style: string;
      end: { title: string; line: string; button: string };
    }
  | {
      type: "edit";
      label: string;
      title: string;
      caption: string;
      background: string;
      views: string[];
      view: string;
    }
  | { type: "share"; label: string; exports: string[] }
  | {
      type: "covers";
      label: string;
      headline: string;
      layouts: string[];
      destinations: string[];
      youtube: string;
    };

export type Stage = {
  id: string;
  title: string;
  items: { feature: string; text: string }[];
  art: StageArt;
  /* One of the videos in content/videos.yaml, by its id: a button under
   * the items opens it in a large player. */
  video?: string;
};

export type FeaturesContent = { head: Head; title: string; stages: Stage[] };

export type Question = { q: string; a: string };

export type FaqContent = { head: Head; title: string; questions: Question[] };

export type PricingContent = {
  head: Head;
  title: string;
  lede: string;
  plans: {
    trial: { name: string; price: string; first: string; sharing: string; button: string };
    subscription: {
      name: string;
      price: string;
      per: string;
      first: string;
      sharing: string;
      button: string;
      note: string;
    };
  };
  sharing_label: string;
  included: string[];
  questions_title: string;
  questions: Question[];
};

/* A video on YouTube (content/videos.yaml). */
export type Video = {
  id: string;
  youtube: string;
  title: string;
  text: string;
  length: string;
  date: string;
};

export type VideosContent = {
  head: Head;
  title: string;
  lede: string;
  feed: string;
  videos: Video[];
};

export type DownloadContent = { head: Head; title: string; lede: string; next: string };

/* A "Showcase Studio vs. <them>" page (content/vs/<name>.yaml). */
export type VsCard = { name: string; price: string; per: string; buys: string };

/* A receipt in the "why the prices differ" picture: what, then how much. */
export type Receipt = { title: string; lines: [string, string][]; total: [string, string] };

export type VsContent = {
  head: Head;
  name: string;
  checked: string;
  sources: string[];
  title: string;
  lede: string;
  cards: { them: VsCard; us: VsCard };
  why: { title: string; text: string[]; receipts: { them: Receipt; us: Receipt } };
  table: {
    title: string;
    them: string;
    us: string;
    rows: { label: string; them: string; us: string }[];
  };
  choose: Record<"us" | "them", { title: string; items: string[] }>;
  questions_title: string;
  questions: Question[];
};

/* The Privacy page (content/privacy.yaml): sections of paragraphs, a
 * list, then more paragraphs, each part optional. */
export type PrivacySection = { title: string; text?: string[]; items?: string[]; after?: string[] };

export type PrivacyContent = {
  head: Head;
  title: string;
  lede: string;
  updated: string;
  sections: PrivacySection[];
};

export type CompareContent = {
  head: Head;
  title: string;
  lede: string;
  link: string;
  /* On every comparison page: the templates, and that they learn. */
  learns: { title: string; text: string[]; kinds: { name: string; text: string }[] };
};

/* Every comparison page, by its file name, which is also its path:
 * content/vs/ngram.yaml is /vs/ngram. */
export const VS: Record<string, VsContent> = Object.fromEntries(
  Object.entries(
    import.meta.glob<{ default: unknown }>("../content/vs/*.yaml", { eager: true }),
  ).map(([file, mod]) => [file.replace(/^.*\/|\.yaml$/g, ""), mod.default as VsContent]),
);

export const SITE = site as SiteContent;
export const HOME = home as HomeContent;
export const FEATURES = features as FeaturesContent;
export const FAQ = faq as FaqContent;
export const PRICING = pricing as PricingContent;
export const DOWNLOAD = download as DownloadContent;
export const VIDEOS = videos as VideosContent;
export const COMPARE = compare as CompareContent;
export const PRIVACY = privacy as PrivacyContent;

/* A video by its id in content/videos.yaml. A wrong id stops the build
 * rather than leaving a hole in the page. */
export function videoById(id: string): Video {
  const video = VIDEOS.videos.find((v) => v.id === id);
  if (!video) throw new Error(`No video "${id}" in content/videos.yaml`);
  return video;
}

/* A page's <head>: its title with the site's name after it, its
 * description, the same for shared links, and its canonical address. */
export function pageHead(path: string, head: Head) {
  const title = `${head.title} · ${SITE.head.title}`;
  return {
    meta: [
      { title },
      { name: "description", content: head.description },
      { property: "og:title", content: title },
      { property: "og:url", content: ORIGIN + path },
      { property: "og:description", content: head.description },
    ],
    links: [{ rel: "canonical", href: ORIGIN + path }],
  };
}
