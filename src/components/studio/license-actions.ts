/* What the gear button (StudioSettings), its Subscription section
 * (LicensePanel), the subscribe dialog (SubscribeDialog) and the export
 * buttons share: the price, a license state's words, and starting a
 * checkout. Full-quality videos are unlimited on the free plan, which
 * shares data instead (docs/telemetry.md), so no export waits for a
 * subscription. */
import { toast } from "sonner";
import { studio, type StudioLicense } from "@/lib/studio";

export const PRICE = "$9.50/month";

/** A license state in a few words: "Free plan", "Subscribed". */
export function pillLabel(license: StudioLicense): string {
  if (license.state === "subscribed") return "Subscribed";
  if (license.state === "payment") return "Payment issue";
  if (license.state === "waiting") return "Waiting for payment…";
  return license.ended ? "Subscription ended" : "Free plan";
}

/** What the gear button carries while the subscription needs the user
 *  (a checkout, a payment issue, a subscription that ended): the words
 *  for its tooltip, and the tone of its dot — amber for a payment issue.
 *  Nothing in good standing, nothing on the free plan (an ordinary
 *  state, not one to act on), and nothing until the studio has said. */
export function settingsNotice(
  license: StudioLicense | null,
): { label: string; tone: "attention" | "note" } | null {
  if (!license || license.state === "subscribed") return null;
  if (license.state === "trial" && !license.ended) return null;
  return { label: pillLabel(license), tone: license.state === "payment" ? "attention" : "note" };
}

/** Starts a checkout; the browser opens on Stripe. */
export async function subscribe() {
  const result = await studio()!.license.checkout();
  if (!result.ok) toast.error("The checkout didn't open", { description: result.error });
}
