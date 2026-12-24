import { describe, expect, it } from "vitest";
import { cleanMessage, cleanPrompt, knownSecretValues } from "./telemetry-clean.mjs";

/* Test values are made up; they only have the shape of real ones. The
 * pieces are joined at run time so the repo's secret scanner doesn't
 * read them as secrets. */
const AWS = ["AKIA", "ABCDEFGHIJKLMNOP"].join("");
const ANTHROPIC = ["sk-ant-", "api03-", "abcdefghijklmnopqrstuvwxyz"].join("");
const TOKEN = ["Qx7", "Lm2Pz9", "Rt4Vb8Nw1Ks6Hy3Jd5Fg0Ac"].join("");

describe("cleanPrompt", () => {
  it("leaves ordinary text alone", () => {
    const text = "Shorten slide 2 and use the screenshot from 2026-12-02 at 8.55.05";
    expect(cleanPrompt(text)).toEqual({ text, redactions: 0 });
  });

  it("keeps a git sha and a file path", () => {
    const sha = "0b53f30c9a1d4e5f60718293a4b5c6d7e8f90123";
    expect(cleanPrompt(`Compare with ${sha}`).redactions).toBe(0);
    expect(cleanPrompt("Open showcases/demo/assets/shot-mirror.png").redactions).toBe(0);
  });

  it("takes out keys of known formats", () => {
    const { text, redactions } = cleanPrompt(`Use ${AWS} and ${ANTHROPIC}`);
    expect(text).toBe("Use [REDACTED:aws-key] and [REDACTED:anthropic-key]");
    expect(redactions).toBe(2);
  });

  it("takes out a random token", () => {
    expect(cleanPrompt(`token ${TOKEN}`).text).toBe("token [REDACTED:token]");
  });

  it("takes out values this computer knows", () => {
    const known = knownSecretValues({ ELEVENLABS_API_KEY: "abc123def456" }, [
      'STRIPE_SECRET="whsec_9876543210"\nPLAIN=hello-there-friend',
    ]);
    expect(known).toEqual(["abc123def456", "whsec_9876543210"]);
    expect(cleanPrompt("the key is abc123def456", { knownValues: known }).text).toBe(
      "the key is [REDACTED:env]",
    );
  });

  it("takes out personal details", () => {
    const { text } = cleanPrompt(
      "Mail pat@example.com or call (617) 555-0100. File: /Users/pat/Desktop/a.png",
    );
    expect(text).toBe("Mail [REDACTED:email] or call [REDACTED:phone]. File: ~/Desktop/a.png");
  });

  it("takes out links to accounts and posts, keeping the site", () => {
    const { text } = cleanPrompt(
      "My channel is https://www.youtube.com/@somebody and the video https://youtu.be/abc123",
    );
    expect(text).toBe(
      "My channel is [REDACTED:account-link youtube.com] and the video [REDACTED:account-link youtu.be]",
    );
  });

  it("takes out query strings from other links", () => {
    expect(cleanPrompt("See https://example.com/page?user=42&t=9").text).toBe(
      "See https://example.com/page?[REDACTED:query]",
    );
  });

  it("cuts a big paste", () => {
    const { text } = cleanPrompt("a".repeat(800));
    expect(text).toBe(`${"a".repeat(500)} [truncated 300 chars]`);
  });
});

describe("cleanMessage", () => {
  it("cuts every path to its file name", () => {
    const { text } = cleanMessage(
      "ENOENT: no such file, open '/Users/pat/Library/my-launch/showcase.yaml'",
    );
    expect(text).toBe("ENOENT: no such file, open '…/showcase.yaml'");
  });
});
