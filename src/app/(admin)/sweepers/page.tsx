"use client";

import { useId, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Modal } from "@/components/Dialogs";
import { useToast } from "@/components/Shell";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, PageHeader } from "@/components/ui";
import { api, ApiError, getCsrf } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { everyProblem, fileProblem, MAX_NAME, mb, summary, sweeperError, type Sweeper, type SweeperLimits, type SweeperList } from "@/lib/sweepers";
import { useApi, usePoll } from "@/lib/useApi";

const explain = (e: unknown) => (e instanceof ApiError ? sweeperError(e.code, e.message) : "Something went wrong.");

/** The file goes to this site's server as a form, which passes it on unchanged. */
async function upload(file: File, name: string): Promise<void> {
  const form = new FormData();
  form.append("file", file);
  if (name) form.append("name", name);
  let res: Response;
  try {
    res = await fetch("/api/sweepers", { method: "POST", body: form, headers: { "X-CSRF-Token": getCsrf(), Accept: "application/json" }, credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "network", "Could not reach the server. Check your connection.");
  }
  if (res.ok) return;
  const err = ((await res.json().catch(() => undefined)) as { error?: { code?: string; message?: string } } | undefined)?.error;
  throw new ApiError(res.status, err?.code ?? (res.status === 413 ? "too_large" : "error"), err?.message ?? `Upload failed (${res.status})`);
}

export default function SweepersPage() {
  const q = useApi<SweeperList>("/sweepers");
  // the server converts a new upload in a few seconds
  usePoll(!!q.data?.sweepers.some((s) => s.status === "processing"), q.reload, 3000);
  const d = q.data;

  return (
    <>
      <PageHeader title="Sweepers" subtitle="Short Blac Music audio that the app plays between songs. While one plays, listeners cannot skip it." />
      {q.error && !d ? (
        q.error.code === "not_available" ? (
          <Empty>{sweeperError("not_available", "")}</Empty>
        ) : (
          <ErrorBox error={q.error} onRetry={q.reload} />
        )
      ) : !d ? (
        <Loading />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <HowOften key={d.everySongs} d={d} onSaved={q.reload} />
            <Add limits={d.limits} full={d.sweepers.length >= d.limits.maxSweepers} onAdded={q.reload} />
          </div>
          <List d={d} onChanged={q.reload} />
          <p className="text-xs text-muted">Changes can take about 5 minutes to reach listeners.</p>
        </div>
      )}
    </>
  );
}

function HowOften({ d, onSaved }: { d: SweeperList; onSaved: () => void }) {
  const toast = useToast();
  const [typed, setTyped] = useState(String(d.everySongs));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useId();
  const problem = everyProblem(typed, d.limits.maxEverySongs);
  const now = summary(d);

  return (
    <Card title="How often">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (problem || busy) return;
          setBusy(true);
          setError("");
          try {
            await api("/sweepers/settings", { method: "PUT", body: { everySongs: Number(typed) } });
            toast(Number(typed) === 0 ? "Sweepers switched off" : "Saved");
            onSaved();
          } catch (err) {
            setError(explain(err));
          } finally {
            setBusy(false);
          }
        }}
        className="space-y-3"
      >
        <Field label="Play after every N songs (0 = off)" htmlFor={id}>
          <div className="flex items-center gap-2">
            <Input id={id} inputMode="numeric" className="w-24" value={typed} onChange={(e) => setTyped(e.target.value.trim())} />
            <Button type="submit" variant="primary" disabled={!!problem || busy || Number(typed) === d.everySongs}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </div>
        </Field>
        {problem && <p className="text-sm text-danger-ink">{problem}</p>}
        {error && <ErrorBox error={error} />}
        <p className="flex items-start gap-2 text-sm">
          <Badge tone={now.on ? "green" : "gray"}>{now.on ? "On" : "Off"}</Badge>
          <span className="text-muted">{now.text}</span>
        </p>
      </form>
    </Card>
  );
}

function Add({ limits, full, onAdded }: { limits: SweeperLimits; full: boolean; onAdded: () => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const idF = useId();
  const idN = useId();
  const problem = file ? fileProblem(file, limits) : "";

  return (
    <Card title="Add a sweeper">
      {full ? (
        <p className="text-sm text-muted">There are {limits.maxSweepers} sweepers, the most allowed. Delete one to add another.</p>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!file || problem || busy) return;
            setBusy(true);
            setError("");
            try {
              await upload(file, name.trim());
              toast("Uploaded. It is switched off until you switch it on.");
              setFile(null);
              setName("");
              if (input.current) input.current.value = "";
              onAdded();
            } catch (err) {
              setError(explain(err));
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3"
        >
          <Field label="Audio file" htmlFor={idF} hint={`MP3 is best. Up to ${mb(limits.maxBytes)} and ${limits.maxDurationSec} seconds.`}>
            <input id={idF} ref={input} type="file" accept="audio/*" className="block w-full text-sm file:mr-3 file:h-8 file:cursor-pointer file:rounded-control file:border file:border-line file:bg-panel file:px-3 file:text-sm file:font-medium" onChange={(e) => (setFile(e.target.files?.[0] ?? null), setError(""))} />
          </Field>
          <Field label="Name (optional)" htmlFor={idN}>
            <Input id={idN} value={name} maxLength={MAX_NAME} placeholder="The file name is used if empty" onChange={(e) => setName(e.target.value)} />
          </Field>
          {(problem || error) && <ErrorBox error={problem || error} />}
          <Button type="submit" variant="primary" disabled={!file || !!problem || busy}>
            {busy ? "Uploading…" : "Upload"}
          </Button>
        </form>
      )}
    </Card>
  );
}

function List({ d, onChanged }: { d: SweeperList; onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const [renaming, setRenaming] = useState<Sweeper | null>(null);
  const [deleting, setDeleting] = useState<Sweeper | null>(null);
  const lastOne = (s: Sweeper) => s.active && d.sweepers.filter((x) => x.active).length === 1;

  async function toggle(s: Sweeper) {
    setBusy(s.id);
    try {
      await api(`/sweepers/${s.id}`, { method: "PATCH", body: { active: !s.active } });
      toast(s.active ? `"${s.name}" switched off` : `"${s.name}" switched on`);
    } catch (e) {
      toast(explain(e), "error");
    } finally {
      setBusy("");
      onChanged();
    }
  }

  return (
    <Card title={`Sweepers (${d.sweepers.length})`}>
      {d.sweepers.length === 0 ? (
        <p className="text-sm text-muted">No sweepers yet. Upload one, then switch it on.</p>
      ) : (
        <>
          <p className="mb-2 text-xs text-muted">Switched-on sweepers play in this order, one each time.</p>
          <ol className="divide-y divide-line">
            {d.sweepers.map((s, i) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                <span className="w-5 text-sm tabular-nums text-muted">{i + 1}</span>
                <div className="min-w-0 flex-1 basis-48">
                  <div className="break-words text-sm font-semibold">{s.name}</div>
                  <div className="text-xs text-muted">
                    {s.status === "ready" ? `${(s.durationMs / 1000).toFixed(1)} s · ${mb(s.sizeBytes)} · added ${fmtDate(s.createdAt)}` : `added ${fmtDate(s.createdAt)}`}
                  </div>
                  {s.status === "failed" && <div className="text-xs text-danger-ink">{s.error || "It could not be converted."} Delete it and upload another file.</div>}
                </div>
                {s.status === "ready" && s.url ? <audio controls preload="none" src={`/api/sweepers/${s.id}/audio`} aria-label={`Listen to ${s.name}`} className="h-9 w-full max-w-64" onPlay={(e) => document.querySelectorAll("audio").forEach((a) => a !== e.currentTarget && a.pause())} /> : null}
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <Badge tone={s.status === "failed" ? "red" : s.status === "processing" ? "amber" : s.active ? "green" : "gray"}>{s.status === "failed" ? "Failed" : s.status === "processing" ? "Processing…" : s.active ? "On" : "Off"}</Badge>
                  <Button small role="switch" aria-checked={s.active} aria-label={`${s.name} is ${s.active ? "on" : "off"}`} disabled={busy !== "" || (!s.active && s.status !== "ready")} onClick={() => void toggle(s)}>
                    {s.active ? "Switch off" : "Switch on"}
                  </Button>
                  <Button small onClick={() => setRenaming(s)}>
                    Rename
                  </Button>
                  <Button small variant="danger" aria-label={`Delete ${s.name}`} onClick={() => setDeleting(s)}>
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
      <Modal open={!!renaming} title="Rename sweeper" onClose={() => setRenaming(null)}>
        {renaming && (
          <Rename
            sweeper={renaming}
            onClose={() => setRenaming(null)}
            onDone={() => {
              setRenaming(null);
              toast("Renamed");
              onChanged();
            }}
          />
        )}
      </Modal>
      <ConfirmDialog
        open={!!deleting}
        title={`Delete "${deleting?.name ?? ""}"?`}
        description={`The audio is removed for good.${deleting && lastOne(deleting) ? " It is the only one switched on, so listeners will hear no sweeper." : ""}`}
        confirmLabel="Delete sweeper"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          try {
            await api(`/sweepers/${deleting!.id}`, { method: "DELETE" });
            toast("Sweeper deleted");
          } catch (e) {
            // already gone is as good as deleted
            if (!(e instanceof ApiError) || e.code !== "not_found") throw e;
          }
          onChanged();
        }}
      />
    </Card>
  );
}

function Rename({ sweeper, onClose, onDone }: { sweeper: Sweeper; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(sweeper.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useId();
  const ready = name.trim().length >= 1 && name.trim() !== sweeper.name;
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ready || busy) return;
        setBusy(true);
        setError("");
        try {
          await api(`/sweepers/${sweeper.id}`, { method: "PATCH", body: { name: name.trim() } });
          onDone();
        } catch (err) {
          setError(explain(err));
          setBusy(false);
        }
      }}
    >
      <Field label="Name" htmlFor={id}>
        <Input id={id} value={name} maxLength={MAX_NAME} autoFocus onChange={(e) => setName(e.target.value)} />
      </Field>
      {error && <ErrorBox error={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!ready || busy}>
          {busy ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
