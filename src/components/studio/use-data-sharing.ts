/* What the page knows about data sharing (docs/telemetry.md, section 5):
 * the studio's answer to telemetry-settings, read again whenever the
 * license changes, and the subscriber's diagnostics switch. Shared by the
 * settings' Data sharing section, the first-run notice and the Export
 * menu. */
import { useCallback, useEffect, useState } from "react";
import { dataSharing, useLicense, type StudioDataSharing } from "@/lib/studio";

/** The studio's answer: undefined while asking, null when it can't say. */
export type DataSharingState = StudioDataSharing | null | undefined;

/** What is shared now, and the subscriber's diagnostics switch. */
export function useDataSharing() {
  const license = useLicense();
  const [sharing, setSharing] = useState<DataSharingState>(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const result = await dataSharing.settings();
    setSharing(
      result.ok && result.policy
        ? {
            policy: result.policy,
            subscriber: Boolean(result.subscriber),
            diagnostics: result.diagnostics !== false,
            device: result.device ?? null,
          }
        : null,
    );
  }, []);

  /* The plan follows the license: ask again whenever it changes. */
  useEffect(() => {
    void refresh();
  }, [refresh, license?.state, license?.hasKey]);

  const setDiagnostics = async (on: boolean) => {
    setSaving(true);
    setError(null);
    const result = await dataSharing.setDiagnostics(on);
    if (!result.ok) setError(result.error ?? "The setting wasn't saved");
    await refresh();
    setSaving(false);
  };

  return { sharing, saving, error, refresh, setDiagnostics };
}

/** True on the free plan: template data is sent. Unknown counts as not
 *  free, so nothing claims the user is sharing before the studio says. */
export function isFreePlan(sharing: DataSharingState): boolean {
  return Boolean(sharing && !sharing.subscriber && sharing.policy.templates);
}
