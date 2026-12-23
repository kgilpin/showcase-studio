/* What each prompt was about (docs/telemetry.md, section 6, step 2).
 * The computer doesn't work this out; this does, from one session's
 * prompt and tool_call events in time order:
 *
 *   prompt A ─┐ held: before the session's first tool call that names
 *   prompt B ─┘ a showcase, so they go to that call's showcases
 *   prompt C ── tool_call(X) tool_call(Y)     C is direct for X and Y
 *   prompt D                                  no call after it: D is
 *                                             context for X and Y, the
 *                                             showcases worked on so far
 *   prompt E ── tool_call(X)                  E is direct for X
 *
 * A prompt that touched three showcases counts for each of them. */

/** Groups events by Claude Code session. A session's hash comes from
 *  one computer, but the device is part of the key in case two collide. */
function bySession(events) {
  const sessions = new Map();
  for (const e of events) {
    if (e.type !== "prompt" && e.type !== "tool_call") continue;
    const key = `${e.device}/${e.session}`;
    if (!sessions.has(key)) sessions.set(key, []);
    sessions.get(key).push(e);
  }
  return sessions;
}

/** Returns a list of { prompt, showcaseKey, how } with how "direct" or
 *  "context", one per showcase a prompt is about, and the prompts that
 *  are about none (a session that never named a showcase). Events must
 *  be in time order. */
export function attributePrompts(events) {
  const out = [];
  const unattributed = [];
  for (const list of bySession(events).values()) {
    // Split the session at each prompt: the prompt, then the calls after it.
    const before = new Set(); // showcases named by calls before any prompt
    const segments = [];
    for (const e of list) {
      if (e.type === "prompt") segments.push({ prompt: e, named: new Set() });
      else {
        const target = segments.length ? segments[segments.length - 1].named : before;
        for (const key of e.data.showcases) target.add(key);
      }
    }
    const first = segments.findIndex((s) => s.named.size);
    const worked = new Set(before);
    segments.forEach((segment, i) => {
      let direct = segment.named;
      if (!direct.size && !before.size && first !== -1 && i < first) direct = segments[first].named;
      if (direct.size) {
        for (const showcaseKey of direct)
          out.push({ prompt: segment.prompt, showcaseKey, how: "direct" });
      } else if (worked.size) {
        for (const showcaseKey of worked)
          out.push({ prompt: segment.prompt, showcaseKey, how: "context" });
      } else {
        unattributed.push(segment.prompt);
      }
      for (const key of segment.named) worked.add(key);
    });
  }
  return { attributed: out, unattributed };
}
