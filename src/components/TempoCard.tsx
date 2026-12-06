"use client";

import { useState, type FormEvent } from "react";
import { useToast } from "@/components/Shell";
import { Button, Card, ErrorBox, Field, Input, Loading } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { describeTempo, MAX_BPM, MIN_BPM, otherCounts, parseBpm, type Tempo } from "@/lib/tempo";
import { useApi } from "@/lib/useApi";

/** A song's beats a minute, with the means to correct it. It saves by itself, apart from the rest of the page. */
export function TempoCard({ trackId, className }: { trackId: string; className?: string }) {
  const toast = useToast();
  const q = useApi<Tempo>(`/tracks/${trackId}/tempo`);
  const [saved, setSaved] = useState<{ tempo: Tempo; over: Tempo | undefined }>();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string>();
  // a server from before tempo has nothing to show here
  if (q.error?.code === "not_available") return null;
  const tempo = saved && saved.over === q.data ? saved.tempo : q.data;

  async function put(bpm: number | null) {
    setBusy(true);
    setFailed(undefined);
    try {
      const next = await api<Tempo>(`/tracks/${trackId}/tempo`, { method: "PUT", body: { bpm } });
      setSaved({ tempo: next, over: q.data });
      setText("");
      toast(bpm === null ? "Back to the estimate from the audio" : `Tempo set to ${bpm} BPM`);
    } catch (e) {
      setFailed(e instanceof ApiError ? e.message : "Could not save the tempo.");
    } finally {
      setBusy(false);
    }
  }

  const typed = parseBpm(text);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (typed !== undefined) void put(typed);
  }

  return (
    <Card title="Tempo" className={className}>
      {q.error ? (
        <ErrorBox error={q.error} onRetry={q.reload} />
      ) : !tempo ? (
        <Loading rows={2} />
      ) : (
        <>
          <p className="text-lg font-semibold tabular-nums">{tempo.bpm === null ? "Unknown" : `${tempo.bpm} BPM`}</p>
          <p className="mt-0.5 text-sm text-muted">{describeTempo(tempo)}</p>
          <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-2">
            <Field label="Correct it (beats a minute)" htmlFor="bpm">
              <Input id="bpm" inputMode="decimal" className="w-36" value={text} placeholder={`${MIN_BPM} to ${MAX_BPM}`} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Button type="submit" disabled={busy || typed === undefined}>
              Set tempo
            </Button>
            {otherCounts(tempo.bpm ?? tempo.estimate).map((c) => (
              <Button key={c.label} disabled={busy} onClick={() => void put(c.bpm)}>
                {c.label}: {c.bpm}
              </Button>
            ))}
            {tempo.status === "set" && (
              <Button disabled={busy} onClick={() => void put(null)}>
                Use the estimate
              </Button>
            )}
          </form>
          {failed && (
            <div className="mt-2">
              <ErrorBox error={failed} />
            </div>
          )}
          <p className="mt-3 text-xs text-muted">Used to follow a song with others of a similar speed. If the beat you would tap feels half or double this, correct it.</p>
        </>
      )}
    </Card>
  );
}
