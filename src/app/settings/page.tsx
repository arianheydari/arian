"use client";

import { useQuery } from "@/lib/useQuery";
import {
  Bell,
  CloudCheck,
  DownloadSimple,
  SignOut,
  Table,
  UploadSimple,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PlateLegend } from "@/components/ui/PlateLegend";
import { Screen } from "@/components/ui/Screen";
import { Segmented } from "@/components/ui/Segmented";
import {
  backupStatus,
  dataCounts,
  downloadBackup,
  downloadSetsCsv,
  restoreBackup,
  type Counts,
} from "@/lib/backup";
import { formatDate } from "@/lib/date";
import { askToNotify, fireRest, restSoundOn, setRestSound } from "@/lib/rest";
import { signOut } from "@/lib/supabase";

/* =========================================================================
   PLAN.md section 9. The log lives in one Supabase account now, which
   survives a cleared cache. It does not survive a deleted project or a bad
   restore, so the backup file is still the only copy that is mine alone.

   Restore replaces everything, so it asks twice, the same way deleting a
   session does. One tap arms it, the second one does it.
   ========================================================================= */

function CountList({ counts }: { counts: Counts }) {
  const rows: Array<[string, number]> = [
    ["Exercises", counts.exercises],
    ["Programs", counts.programs],
    ["Sessions", counts.sessions],
    ["Sets", counts.sets],
  ];
  return (
    <ul data-counts className="flex flex-col gap-1">
      {rows.map(([label, n]) => (
        <li key={label} className="flex items-baseline justify-between gap-3">
          <span className="text-body text-ink-muted">{label}</span>
          <span className="num text-body text-ink">{n}</span>
        </li>
      ))}
    </ul>
  );
}

export default function SettingsPage() {
  const counts = useQuery(() => dataCounts(), []);
  const status = useQuery(() => backupStatus(), [], ["settings", "sessions"]);

  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<File | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  /* Read once, on the client. AuthGate renders a loading screen until the
     session resolves, so this component's first render is never the one the
     server produced and reading storage here cannot desync hydration. */
  const [sound, setSound] = useState(() => restSoundOn());
  /** Null until the button is pressed. Only then is there anything to say. */
  const [permission, setPermission] = useState<NotificationPermission | null>(null);

  const say = (text: string) => {
    setMessage(text);
    setError(null);
  };

  /** Every button here is a network call now, so every one can fail. */
  const attempt = async (run: () => Promise<string>) => {
    try {
      say(await run());
    } catch (err) {
      setMessage(null);
      setError(err instanceof Error ? err.message : "That did not work.");
    }
  };

  const backup = () =>
    attempt(async () => {
      const written = await downloadBackup();
      return `Backup written. ${written.sessions} sessions, ${written.sets} sets.`;
    });

  const csv = () =>
    attempt(async () => `CSV written. ${await downloadSetsCsv()} set rows.`);

  const leave = async () => {
    await signOut();
    // The auth listener in AuthGate swaps to the login screen on its own.
    // No redirect, no router call.
  };

  /** Second tap. The file was chosen and shown on the first one. */
  const restore = async () => {
    if (!pending) return;
    try {
      const written = await restoreBackup(await pending.text());
      setPending(null);
      if (fileRef.current) fileRef.current.value = "";
      say(`Restored. ${written.sessions} sessions, ${written.sets} sets.`);
    } catch (err) {
      setMessage(null);
      setError(err instanceof Error ? err.message : "That file could not be read.");
    }
  };

  return (
    <Screen
      title="Settings"
      status={
        status?.lastBackupAt
          ? `Last backup ${formatDate(status.lastBackupAt)}`
          : "Never backed up"
      }
    >
      <Card title="Backup">
        {/* The date itself is in the masthead. This line is only the verdict. */}
        <p className="text-body text-ink-muted">
          {status?.due ? (
            <span className="font-medium text-warn">
              Due now. The nag returns every {status.nagDays} days.
            </span>
          ) : (
            "Up to date."
          )}
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <Button
            full
            size="lg"
            icon={<DownloadSimple size={18} weight="bold" />}
            onClick={backup}
          >
            Export backup
          </Button>
          <Button
            full
            variant="secondary"
            icon={<Table size={16} weight="bold" />}
            onClick={csv}
          >
            Export sets as CSV
          </Button>
        </div>
        <p className="mt-3 text-small text-ink-muted">
          The JSON file is the one that can be restored. The CSV is for reading
          elsewhere, and is never read back in.
        </p>
      </Card>

      <Card title="Restore">
        <p className="text-body text-ink-muted">
          Reading a backup file replaces everything in this account. It is not a
          merge.
        </p>

        <label
          htmlFor="restore-file"
          className="no-select mt-4 flex min-h-[var(--tap-lg)] w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-line-strong bg-surface px-5 text-body font-medium text-ink active:bg-sunken"
        >
          <UploadSimple size={16} weight="bold" />
          {pending ? "Choose a different file" : "Choose backup file"}
        </label>
        <input
          ref={fileRef}
          id="restore-file"
          type="file"
          accept="application/json,.json"
          className="sr-only absolute h-0 w-0 opacity-0"
          onChange={(e) => {
            setPending(e.target.files?.[0] ?? null);
            setMessage(null);
            setError(null);
          }}
        />

        {pending && (
          <div className="mt-3 flex flex-col gap-2">
            <p data-pending className="text-small text-ink-muted">
              Ready: {pending.name}
            </p>
            <Button full variant="danger" onClick={restore}>
              Replace everything with this file
            </Button>
          </div>
        )}
      </Card>

      {(message || error) && (
        <p
          data-result
          className={`text-body font-medium ${error ? "text-negative" : "text-positive"}`}
        >
          {error ?? message}
        </p>
      )}

      {/* What the rest timer can and cannot do. The copy promises only what
          the platform actually delivers: a client-side alert needs the page
          alive, and no amount of code changes that. */}
      <Card title="Rest alerts">
        <Segmented<"on" | "off">
          label="Beep"
          value={sound ? "on" : "off"}
          options={[
            { value: "on", label: "Beep" },
            { value: "off", label: "Silent" },
          ]}
          onChange={(v) => {
            setSound(v === "on");
            setRestSound(v === "on");
          }}
        />

        <div className="mt-4 flex flex-col gap-2">
          {/* The permission request has to sit inside a real click. Asked for
              from an effect or a timer, iOS refuses it without a word. */}
          <Button
            full
            variant="secondary"
            icon={<Bell size={16} weight="bold" />}
            onClick={async () => setPermission(await askToNotify())}
          >
            Allow notifications
          </Button>
          <Button full variant="ghost" onClick={() => fireRest()}>
            Test the alert
          </Button>
        </div>

        {permission && (
          <p data-permission className="mt-3 text-small text-ink-muted">
            {permission === "granted"
              ? "Notifications are allowed."
              : "Notifications are blocked. The beep and the buzz still work."}
          </p>
        )}

        <p className="mt-3 text-small text-ink-muted">
          The alert needs the screen on. Rest runs while the app is open, and
          the phone keeps the screen awake by itself. With the screen locked,
          iPhone stops the app&apos;s clock and nothing can ring. Vibration is
          Android only.
        </p>
      </Card>

      <Card title="In this account">
        {counts ? (
          <CountList counts={counts} />
        ) : (
          <p role="status" className="text-body text-ink-muted">
            Counting…
          </p>
        )}
        <p className="mt-3 flex items-start gap-2 text-small text-ink-muted">
          <CloudCheck size={16} className="mt-0.5 shrink-0" />
          Weights are in kilograms. The log is stored in the cloud, under your
          account. Signing in on another device shows the same sessions.
        </p>
      </Card>

      {/* The one place the colour code is written down. It belongs in the
          drawer you open when you want to know something, not repeated on
          every row that draws a bar. */}
      <Card title="Reading a load bar">
        <PlateLegend />
        <Link
          href="/kit"
          className="mt-4 inline-flex min-h-[var(--tap)] items-center text-body font-medium text-accent underline underline-offset-4"
        >
          Every colour and control
        </Link>
      </Card>

      {/* Last on the screen, and behind a second tap. Signing out with no
          signal is a locked door: the login screen cannot reach the server
          to let you back in. SUPABASE.md section 11. */}
      <Card title="Account">
        <p className="text-body text-ink-muted">
          Signing out needs a connection to sign back in. Do not do it at the
          gym.
        </p>
        <div className="mt-4">
          {armed ? (
            <Button full variant="danger" onClick={leave}>
              Yes, sign out
            </Button>
          ) : (
            <Button
              full
              variant="secondary"
              icon={<SignOut size={16} weight="bold" />}
              onClick={() => setArmed(true)}
            >
              Sign out
            </Button>
          )}
        </div>
      </Card>
    </Screen>
  );
}
