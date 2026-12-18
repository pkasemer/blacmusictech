"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Modal } from "@/components/Dialogs";
import { ImagePicker, type ChosenImage } from "@/components/ImagePicker";
import { NotificationTarget } from "@/components/NotificationTarget";
import { useToast } from "@/components/Shell";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, PageHeader, Select, Table, Td, Textarea, Th } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { bySlot, homeError, slotProblem, TARGETS, toInstant, toLocalBox, type Hero, type HomeSection, type HomeView, type Pin, type TargetType } from "@/lib/home";
import type { PickItem } from "@/lib/notifications";
import { useApi } from "@/lib/useApi";

const explain = (e: unknown) => (e instanceof ApiError ? homeError(e.code, e.message) : "Could not save.");

/** Choose the release, artist or playlist by searching for it; only things listeners can already see are offered. */
function TargetFields({ type, item, onType, onItem }: { type: TargetType; item: PickItem | null; onType: (t: TargetType) => void; onItem: (i: PickItem | null) => void }) {
  const a = useId();
  return (
    <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
      <Field label="Opens" htmlFor={a}>
        <Select id={a} className="w-full" value={type} onChange={(e) => (onType(e.target.value as TargetType), onItem(null))}>
          {TARGETS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
      </Field>
      <div>
        <span className="mb-1 block text-xs font-medium text-ink">Which one</span>
        <NotificationTarget key={type} type={type === "release" ? "album" : type} value={item} onChange={onItem} />
      </div>
    </div>
  );
}

function HeroForm({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const toast = useToast();
  const [type, setType] = useState<TargetType>("release");
  const [item, setItem] = useState<PickItem | null>(null);
  const id = item?.id ?? "";
  const [image, setImage] = useState<ChosenImage | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [starts, setStarts] = useState("");
  const [ends, setEnds] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const a = useId();
  const b = useId();
  const c = useId();
  const d = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!id || busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/home/hero", { method: "PUT", body: { targetType: type, targetId: id, ...(title.trim() ? { title: title.trim() } : {}), ...(subtitle.trim() ? { subtitle: subtitle.trim() } : {}), ...(image ? { imageId: image.id } : {}), ...(starts ? { startsAt: toInstant(starts) } : {}), ...(ends ? { endsAt: toInstant(ends) } : {}) } });
      toast("Hero set");
      onDone();
      onClose();
    } catch (err) {
      setError(explain(err));
      setBusy(false);
    }
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      <TargetFields type={type} item={item} onType={setType} onItem={setItem} />
      <ImagePicker
        value={image}
        onChange={setImage}
        fallbackNote={item ? `Listeners see the ${type}'s own picture unless you upload one here.` : "Listeners see the picture of what it opens unless you upload one here."}
        hint="A wide picture works best (JPEG, PNG or WebP, up to 10 MB)."
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title (optional)" htmlFor={a} hint="Up to 80 characters. Empty uses the title of what it opens.">
          <Input id={a} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Subtitle (optional)" htmlFor={b} hint="Up to 120 characters, for example “Out now”.">
          <Input id={b} value={subtitle} maxLength={120} onChange={(e) => setSubtitle(e.target.value)} />
        </Field>
        <Field label="Shows from (optional)" htmlFor={c}>
          <Input id={c} type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} />
        </Field>
        <Field label="Until (optional)" htmlFor={d} hint="A hero set for an overlapping time is replaced.">
          <Input id={d} type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} />
        </Field>
      </div>
      {error && <ErrorBox error={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!id || busy}>
          {busy ? "Saving…" : "Set hero"}
        </Button>
      </div>
    </form>
  );
}

function PinForm({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const toast = useToast();
  const [slot, setSlot] = useState("new_this_week");
  const [type, setType] = useState<TargetType>("release");
  const [item, setItem] = useState<PickItem | null>(null);
  const id = item?.id ?? "";
  const [position, setPosition] = useState("");
  const [expires, setExpires] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const a = useId();
  const b = useId();
  const c = useId();
  const problem = slotProblem(slot);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!id || problem || busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/home/pins", { method: "POST", body: { slot, targetType: type, targetId: id, ...(position !== "" ? { position: Number(position) } : {}), ...(expires ? { expiresAt: toInstant(expires) } : {}) } });
      toast("Pinned");
      onDone();
      onClose();
    } catch (err) {
      setError(explain(err));
      setBusy(false);
    }
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field label="Slot" htmlFor={a} hint={problem || "The shelf it appears on. The app shows the slots it knows and ignores the rest."}>
        <Input id={a} value={slot} onChange={(e) => setSlot(e.target.value.toLowerCase())} autoComplete="off" />
      </Field>
      <TargetFields type={type} item={item} onType={setType} onItem={setItem} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Place (optional)" htmlFor={b} hint="0–1000. Lower comes first.">
          <Input id={b} type="number" min={0} max={1000} value={position} onChange={(e) => setPosition(e.target.value)} />
        </Field>
        <Field label="Drops off (optional)" htmlFor={c}>
          <Input id={c} type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} />
        </Field>
      </div>
      {error && <ErrorBox error={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!id || !!problem || busy}>
          {busy ? "Saving…" : "Pin"}
        </Button>
      </div>
    </form>
  );
}

function ScheduleForm({ s, onDone, onClose }: { s: HomeSection; onDone: () => void; onClose: () => void }) {
  const toast = useToast();
  const [from, setFrom] = useState(toLocalBox(s.liveFrom));
  const [until, setUntil] = useState(toLocalBox(s.liveUntil));
  const [note, setNote] = useState(s.editorialNote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const a = useId();
  const b = useId();
  const c = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      // an empty box clears the date
      await api(`/playlist-groups/${s.id}`, { method: "PATCH", body: { liveFrom: toInstant(from) ?? null, liveUntil: toInstant(until) ?? null, editorialNote: note.trim() } });
      toast("Schedule saved");
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError && err.code === "validation_error" ? err.message : explain(err));
      setBusy(false);
    }
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Goes live" htmlFor={a} hint="Empty: no start. A future time keeps it off until then.">
          <Input id={a} type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Goes off" htmlFor={b} hint="Empty: stays on. Must be in the future and after it goes live.">
          <Input id={b} type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} />
        </Field>
      </div>
      <Field label="Editorial note" htmlFor={c} hint={`For the team only, ${note.length} of 200.`}>
        <Textarea id={c} rows={2} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error && <ErrorBox error={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}

function window(from: string | null, until: string | null): string {
  if (!from && !until) return "No schedule";
  return `${from ? `From ${fmtDateTime(from)}` : "Already on"}${until ? ` until ${fmtDateTime(until)}` : ""}`;
}

function HeroLine({ h }: { h: Hero }) {
  return (
    <div className="flex items-center gap-3">
      {h.imageUrl || h.target.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- from the API's own media host
        <img src={h.imageUrl ?? h.target.imageUrl} alt="" className="size-14 shrink-0 rounded-control border border-line object-cover" />
      ) : (
        <span className="flex size-14 shrink-0 items-center justify-center rounded-control border border-line bg-sunken text-[10px] text-faint">No image</span>
      )}
      <div className="min-w-0">
        <div className="truncate font-medium">{h.title || h.target.title}</div>
        {h.subtitle && <div className="truncate text-sm text-muted">{h.subtitle}</div>}
        <div className="text-xs text-muted">
          Opens the {h.target.targetType} “{h.target.title}” · {window(h.startsAt, h.endsAt)}
        </div>
      </div>
    </div>
  );
}

export default function HomeControlPage() {
  const toast = useToast();
  const q = useApi<HomeView>("/home");
  const [heroOpen, setHeroOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [editing, setEditing] = useState<HomeSection | null>(null);
  const [clearing, setClearing] = useState<"hero" | "all" | null>(null);
  const [unpin, setUnpin] = useState<Pin | null>(null);
  const v = q.data;

  return (
    <>
      <PageHeader
        title="Home control"
        subtitle="What listeners see at the top of the app's Home: the hero, pinned items and a banner, and when each section is on."
        actions={
          <Button variant="primary" onClick={() => setHeroOpen(true)}>
            Set hero
          </Button>
        }
      />
      {q.error ? (
        q.error.code === "not_available" || q.error.status === 404 ? (
          <Empty>The server has no Home control yet. It needs the latest Backend update.</Empty>
        ) : (
          <ErrorBox error={q.error} onRetry={q.reload} />
        )
      ) : !v ? (
        <Loading />
      ) : (
        <div className="space-y-4">
          <Card
            title="Hero"
            actions={
              (v.hero || v.upcomingHero.length > 0) && (
                <div className="flex gap-2">
                  {v.hero && (
                    <Button small onClick={() => setClearing("hero")}>
                      Remove this one
                    </Button>
                  )}
                  {v.upcomingHero.length > 0 && (
                    <Button small onClick={() => setClearing("all")}>
                      Remove all, including scheduled
                    </Button>
                  )}
                </div>
              )
            }
          >
            {v.hero ? <HeroLine h={v.hero} /> : <p className="text-sm text-muted">No hero is on show. Listeners see the usual Home.</p>}
            {v.upcomingHero.length > 0 && (
              <div className="mt-4 border-t border-line pt-3">
                <h3 className="mb-2 text-sm font-semibold">Scheduled next</h3>
                <ul className="space-y-3">
                  {v.upcomingHero.map((h) => (
                    <li key={h.id}>
                      <HeroLine h={h} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card
            title="Pinned items"
            actions={
              <Button small onClick={() => setPinOpen(true)}>
                Pin something
              </Button>
            }
          >
            {v.pins.length === 0 ? (
              <p className="text-sm text-muted">Nothing is pinned.</p>
            ) : (
              <div className="space-y-4">
                {bySlot(v.pins).map(([slot, pins]) => (
                  <div key={slot}>
                    <h3 className="mb-1 font-mono text-xs font-semibold text-muted">{slot}</h3>
                    <ul className="divide-y divide-line rounded-control border border-line">
                      {pins.map((p) => (
                        <li key={p.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                          <span className="w-8 shrink-0 text-xs tabular-nums text-muted">{p.position}</span>
                          <span className="min-w-0 flex-1 truncate">
                            <span className="font-medium">{p.target.title}</span> <span className="text-xs text-muted">{p.target.targetType}</span>
                          </span>
                          {p.expiresAt && <span className="text-xs text-muted">drops off {fmtDateTime(p.expiresAt)}</span>}
                          <Button small variant="ghost" aria-label={`Unpin ${p.target.title}`} onClick={() => setUnpin(p)}>
                            Unpin
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card
            title="Banner"
            actions={
              <Link href="/banners">
                <Button small>Manage banners</Button>
              </Link>
            }
          >
            {v.banner ? (
              <p className="text-sm">
                <span className="font-medium">{v.banner.title}</span>
                {v.banner.body && <span className="text-muted"> · {v.banner.body}</span>}
              </p>
            ) : (
              <p className="text-sm text-muted">No banner is on show.</p>
            )}
          </Card>

          <Card title="Sections" flush>
            <Table>
              <thead>
                <tr>
                  <Th>Section</Th>
                  <Th>On now</Th>
                  <Th>Schedule</Th>
                  <Th>Note</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {v.sections.map((s) => (
                  <tr key={s.id} className="hover:bg-sunken/50">
                    <Td>
                      <Link href={`/sections/${s.id}`} className="font-medium hover:underline">
                        {s.title}
                      </Link>
                      <div className="text-xs text-muted">{s.playlistCount} playlist{s.playlistCount === 1 ? "" : "s"}</div>
                    </Td>
                    <Td>{s.live ? <Badge tone="green">Live</Badge> : <Badge>{s.isActive ? "Waiting" : "Off"}</Badge>}</Td>
                    <Td className="text-sm text-muted">{window(s.liveFrom, s.liveUntil)}</Td>
                    <Td className="max-w-xs truncate text-sm text-muted">{s.editorialNote || "–"}</Td>
                    <Td className="text-right">
                      <Button small aria-label={`Schedule ${s.title}`} onClick={() => setEditing(s)}>
                        Schedule…
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      <Modal open={heroOpen} title="Set the hero" onClose={() => setHeroOpen(false)} wide>
        {heroOpen && <HeroForm onDone={q.reload} onClose={() => setHeroOpen(false)} />}
      </Modal>
      <Modal open={pinOpen} title="Pin an item" onClose={() => setPinOpen(false)} wide>
        {pinOpen && <PinForm onDone={q.reload} onClose={() => setPinOpen(false)} />}
      </Modal>
      <Modal open={!!editing} title={editing ? `Schedule “${editing.title}”` : ""} onClose={() => setEditing(null)}>
        {editing && <ScheduleForm s={editing} onDone={q.reload} onClose={() => setEditing(null)} />}
      </Modal>
      <ConfirmDialog
        open={!!clearing}
        title={clearing === "all" ? "Remove every hero?" : "Remove the hero on show?"}
        description={clearing === "all" ? "The one on show and every scheduled one are removed. Listeners see the usual Home." : "Listeners see the usual Home, or the next scheduled hero when its time comes."}
        confirmLabel="Remove"
        onClose={() => setClearing(null)}
        onConfirm={async () => {
          await api(`/home/hero${clearing === "all" ? "?all=true" : ""}`, { method: "DELETE" });
          toast("Hero removed");
          q.reload();
        }}
      />
      <ConfirmDialog
        open={!!unpin}
        title={`Unpin “${unpin?.target.title ?? ""}”?`}
        description="It stops showing in that slot. The release, artist or playlist itself is not touched."
        confirmLabel="Unpin"
        onClose={() => setUnpin(null)}
        onConfirm={async () => {
          if (!unpin) return;
          await api(`/home/pins/${unpin.id}`, { method: "DELETE" });
          toast("Unpinned");
          q.reload();
        }}
      />
    </>
  );
}
