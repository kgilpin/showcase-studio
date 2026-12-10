import { useEffect, useRef, useState } from "react";

import type { Video } from "../content";

/* "Watch the video" under a Features section's items. A click opens the
 * video in a large player over the dimmed page, sized to the window, so
 * the slides and captions are readable. The ✕, a click outside the
 * player, or Esc (until a click lands in the player) closes it.
 *
 * Until the button is clicked, nothing loads from YouTube. The player
 * (from youtube-nocookie.com) is made when the dialog opens and removed
 * when it closes, so the sound stops with it.
 *
 * The frame is 4:3, the shape of the Features videos (the studio's 4:3
 * export), so they play with no bars. */
export function VideoButton({ video }: { video: Video }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button type="button" className="watch" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M8 5.5v13l11-6.5z" />
        </svg>
        Watch the video
        <span className="watch-length">{video.length}</span>
      </button>
      <dialog
        ref={dialog}
        className="video-dialog"
        aria-label={video.title}
        onClose={() => setOpen(false)}
        // A click on the backdrop lands on the dialog itself; a click in
        // the player lands on the iframe or the close button.
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
      >
        {/* First, and focused when the dialog opens, so Esc closes it:
            once a click lands in YouTube's player, Esc goes to the
            player instead, and the ✕ or a click outside closes it. */}
        <button
          type="button"
          className="video-dialog-close"
          aria-label="Close the video"
          autoFocus
          onClick={() => setOpen(false)}
        >
          ✕
        </button>
        {open && (
          <div className="video-dialog-frame">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${video.youtube}?autoplay=1&rel=0`}
              title={video.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </div>
        )}
      </dialog>
    </>
  );
}
