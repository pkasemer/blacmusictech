"use client";

import { useId, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Modal } from "@/components/Dialogs";
import { NotificationTarget } from "@/components/NotificationTarget";
import { Chips } from "@/components/import-parts";
import { IPlus } from "@/components/icons";
import { useToast } from "@/components/Shell";
import { Badge, Button, Empty, ErrorBox, Field, Input, Loading, PageHeader, Pagination, Select, Textarea } from "@/components/ui";
import { api, ApiError, apiUpload, qs } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import type { Taxonomy } from "@/lib/metadata";
import type { UploadedImage } from "@/lib/types";
import {
  audienceLabel,
  countsText,
  DISCOVERY_MODES,
  formProblem,
  IMAGE_TYPES,
  imageProblem,
  MAX_BODY,
  MAX_TITLE,
  notificationError,
  OPENS,
  opensLabel,
  PICK_WORDS,
  PLATFORMS,
  STATUS_LABEL,
  STATUS_TONE,
  toIso,
  whenProblem,
  type AudienceSize,
  type NotificationAudience,
  type NotificationList,
  type NotificationRow,
  type NotificationStatus,
  type Opens,
  type PickItem,
} from "@/lib/notifications";
import { useApi, usePoll } from "@/lib/useApi";

const LIMIT = 25;

const explain = (e: unknown) => (e instanceof ApiError ? notificationError(e.code, e.message) : "Something went wrong.");

export default function NotificationsPage() {
  const toast = useToast();
  const [status, setStatus] = useState<NotificationStatus | "">("");
  const [offset, setOffset] = useState(0);
  const [composing, setComposing] = useState(false);
  const [cancelling, setCancelling] = useState<NotificationRow | null>(null);
  const q = useApi<NotificationList>(`/notifications${qs({ status, limit: LIMIT, offset })}`);
  const tax = useApi<Taxonomy>("/taxonomy");
  const d = q.data;
  // messages are still going out, or something is about to: look again
  usePoll(!!d?.notifications.some((n) => n.status === "scheduled" || n.counts.queued > 0), q.reload, 10_000);
  if (offset > 0 && !q.loading && d && d.notifications.length === 0) setOffset(0);
  const languageName = (id: string | undefined) => tax.data?.languages.find((l) => l.id === id)?.label;
  const count = (s: NotificationStatus) => d?.counts[s] ?? "…";

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Write a message for the app, choose who gets it, and send it now or at a set time. It reaches phones that have the app and allowed notifications."
        actions={
          <Button variant="primary" onClick={() => setComposing(true)}>
            <IPlus size={14} /> New notification
          </Button>
        }
      />
      <div className="mb-4">
        <Chips<NotificationStatus | "">
          label="Status"
          value={status}
          onChange={(v) => (setStatus(v), setOffset(0))}
          options={[
            { value: "", label: "All", count: d ? d.counts.scheduled + d.counts.sent + d.counts.cancelled : "…" },
            { value: "scheduled", label: "Scheduled", count: count("scheduled") },
            { value: "sent", label: "Sent", count: count("sent") },
            { value: "cancelled", label: "Cancelled", count: count("cancelled") },
          ]}
        />
      </div>
      {q.error && !d ? (
        q.error.code === "not_available" ? <Empty>{notificationError("not_available", "")}</Empty> : <ErrorBox error={q.error} onRetry={q.reload} />
      ) : !d ? (
        <Loading />
      ) : d.notifications.length === 0 ? (
        <Empty>{status ? "Nothing here." : "No notifications yet. Write the first one with “New notification”."}</Empty>
      ) : (
        <>
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-panel" aria-label="Notifications">
            {d.notifications.map((n) => (
              <Row key={n.id} n={n} language={languageName(n.audience.language)} onCancel={() => setCancelling(n)} />
            ))}
          </ul>
          <Pagination total={d.total} limit={LIMIT} offset={offset} onChange={setOffset} />
        </>
      )}
      <Compose
        open={composing}
        onClose={() => setComposing(false)}
        languages={tax.data?.languages.filter((l) => l.active !== false) ?? []}
        onDone={(sent) => {
          toast(sent ? "Notification sent" : "Notification scheduled");
          setComposing(false);
          setStatus("");
          setOffset(0);
          q.reload();
        }}
      />
      <ConfirmDialog
        open={!!cancelling}
        title="Cancel this notification?"
        description={cancelling && <>“{cancelling.title}” was set for {fmtDateTime(cancelling.sendAt)}. It will not be sent.</>}
        confirmLabel="Cancel notification"
        onClose={() => setCancelling(null)}
        onConfirm={async () => {
          try {
            await api(`/notifications/${cancelling!.id}/cancel`, { method: "POST" });
          } catch (e) {
            q.reload();
            throw new ApiError(e instanceof ApiError ? e.status : 0, "cancel", explain(e));
          }
          toast("Notification cancelled");
          q.reload();
        }}
      />
    </>
  );
}

function Row({ n, language, onCancel }: { n: NotificationRow; language?: string; onCancel: () => void }) {
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3">
      {n.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- the picture comes from the API's own media host
        <img src={n.imageUrl} alt="" className="size-14 shrink-0 rounded-control border border-line object-cover" loading="lazy" />
      )}
      <div className="min-w-0 flex-1 basis-72">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium">{n.title}</span>
          <Badge tone={STATUS_TONE[n.status]}>{STATUS_LABEL[n.status]}</Badge>
        </div>
        <p className="mt-0.5 line-clamp-2 break-words text-sm text-muted">{n.body}</p>
        <p className="mt-1 text-xs text-muted">
          {audienceLabel(n.audience, language)} · {opensLabel(n.type, n.linkId)}
        </p>
        {n.status === "sent" && (
          <p className="mt-1 text-xs tabular-nums text-muted" data-testid="counts">
            {countsText(n.counts, n.devices)}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2 text-xs text-muted">
        <span>
          {n.status === "scheduled" ? "Goes out " : n.status === "cancelled" ? "Was set for " : "Sent "}
          {fmtDateTime(n.status === "sent" ? (n.queuedAt ?? n.sendAt) : n.sendAt)}
        </span>
        <span>
          {n.status === "cancelled" ? `Cancelled by ${n.cancelledBy || "an administrator"}` : `By ${n.createdBy || "an administrator"}`}
        </span>
        {n.status === "scheduled" && (
          <Button small onClick={onCancel} aria-label={`Cancel ${n.title}`}>
            Cancel
          </Button>
        )}
      </div>
    </li>
  );
}

function Compose({ open, onClose, languages, onDone }: { open: boolean; onClose: () => void; languages: { id: string; label: string }[]; onDone: (sentNow: boolean) => void }) {
  return (
    <Modal open={open} title="New notification" onClose={onClose} wide dismissable={false}>
      {open && <ComposeForm onClose={onClose} languages={languages} onDone={onDone} />}
    </Modal>
  );
}

function ComposeForm({ onClose, languages, onDone }: { onClose: () => void; languages: { id: string; label: string }[]; onDone: (sentNow: boolean) => void }) {
  const ids = [useId(), useId(), useId(), useId(), useId(), useId(), useId(), useId()];
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [opens, setOpens] = useState<Opens>("");
  const [target, setTarget] = useState<PickItem | null>(null);
  const linkId = target?.id ?? "";
  const [skipArt, setSkipArt] = useState(false);
  const [platform, setPlatform] = useState("");
  const [language, setLanguage] = useState("");
  const [mode, setMode] = useState("");
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState("");
  const [image, setImage] = useState<{ id: string; preview: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const audience: NotificationAudience = {
    ...(platform ? { platform: platform as "ios" | "android" } : {}),
    ...(language ? { language } : {}),
    ...(mode ? { discoveryMode: mode } : {}),
  };
  const size = useApi<AudienceSize>(`/notifications/audience${qs({ platform, language, discoveryMode: mode })}`);
  const problem = formProblem({ title, body, opens, linkId }) || (later && !when ? "Choose a date and time." : "");
  const reach = size.data ? `${size.data.users} ${size.data.users === 1 ? "person" : "people"} on ${size.data.devices} ${size.data.devices === 1 ? "device" : "devices"}` : "…";
  // what it opens has a picture of its own (a cover or a photo): that is the notification's picture unless one is added or this is switched off
  const artwork = useApi<{ imageUrl: string }>(opens && target ? `/notifications/artwork${qs({ type: opens, id: target.id })}` : null);
  const art = opens && target ? (artwork.data?.imageUrl ?? "") : "";
  const useArt = !!art && !skipArt && !image;
  const shownPicture = image?.preview ?? (useArt ? art : "");
  const idLabel = OPENS.find((o) => o.value === opens)?.idLabel ?? "";

  async function pick(file: File | undefined) {
    if (!file) return;
    const bad = imageProblem(file);
    if (bad) return setError(bad);
    setError("");
    setUploading(true);
    try {
      const img = await apiUpload<UploadedImage>("/api/images?purpose=cover", file);
      if (img.status !== "ready") throw new ApiError(0, "not_ready", "The picture was not accepted.");
      if (image) URL.revokeObjectURL(image.preview);
      setImage({ id: img.id, preview: URL.createObjectURL(file) });
    } catch (e) {
      setError(explain(e));
    } finally {
      setUploading(false);
      if (picker.current) picker.current.value = "";
    }
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await api("/notifications", {
        method: "POST",
        body: { title: title.trim(), body: body.trim(), ...(opens ? { type: opens, id: linkId.trim() } : {}), ...(image ? { imageId: image.id } : useArt ? { useArtwork: true } : {}), audience, ...(later ? { sendAt: toIso(when) } : {}) },
      });
      onDone(!later);
    } catch (e) {
      setError(explain(e));
      setBusy(false);
      setReview(false);
    }
  }

  if (review) {
    return (
      <div className="space-y-4">
        <div className="rounded-control border border-line bg-sunken/50 p-3 text-sm">
          <p className="font-medium">{title.trim()}</p>
          <p className="mt-0.5 whitespace-pre-line break-words text-muted">{body.trim()}</p>
          {shownPicture && (
            // eslint-disable-next-line @next/next/no-img-element -- a local preview of the chosen file, or the API's own media host
            <img src={shownPicture} alt="Picture in the notification" className="mt-2 max-h-40 rounded-control border border-line" />
          )}
        </div>
        <p className="text-sm">
          {later ? `It will be sent on ${fmtDateTime(toIso(when))} to` : "It will be sent now to"} <strong>{reach}</strong> ({audienceLabel(audience, languages.find((l) => l.id === language)?.label).toLowerCase()}).
          {!later && " A notification that has been sent cannot be taken back."}
        </p>
        {error && <ErrorBox error={error} />}
        <div className="flex justify-end gap-2">
          <Button onClick={() => setReview(false)} disabled={busy}>
            Back
          </Button>
          <Button variant="primary" onClick={submit} disabled={busy}>
            {busy ? "Working…" : later ? "Schedule" : "Send now"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (problem) return;
        // read here, not while drawing: the clock is not part of what the form shows
        const late = later ? whenProblem(when, Date.now()) : "";
        setError(late);
        if (!late) setReview(true);
      }}
    >
      <Field label="Title" htmlFor={ids[0]!} hint={`${title.trim().length}/${MAX_TITLE}`}>
        <Input id={ids[0]} value={title} maxLength={MAX_TITLE} onChange={(e) => setTitle(e.target.value)} autoFocus />
      </Field>
      <Field label="Message" htmlFor={ids[1]!} hint={`${body.trim().length}/${MAX_BODY}`}>
        <Textarea id={ids[1]} rows={3} value={body} maxLength={MAX_BODY} onChange={(e) => setBody(e.target.value)} />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="When it is tapped" htmlFor={ids[2]!}>
          <Select id={ids[2]} className="w-full" value={opens} onChange={(e) => (setOpens(e.target.value as Opens), setTarget(null), setSkipArt(false))}>
            {OPENS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        {opens && (
          <div className="space-y-1 sm:col-span-2">
            <span className="block text-xs font-medium">{idLabel}</span>
            <NotificationTarget key={opens} type={opens} value={target} onChange={(t) => (setTarget(t), setSkipArt(false))} />
          </div>
        )}
      </div>
      <div className="space-y-1">
        <span className="block text-xs font-medium">Picture (optional)</span>
        <div className="flex flex-wrap items-center gap-3">
          {image && (
            // eslint-disable-next-line @next/next/no-img-element -- a local preview of the chosen file
            <img src={image.preview} alt="Chosen picture" className="size-16 rounded-control border border-line object-cover" />
          )}
          {!image && art && (
            // eslint-disable-next-line @next/next/no-img-element -- the picture comes from the API's own media host
            <img src={art} alt={`Artwork of the ${PICK_WORDS[opens as Exclude<Opens, "">].one}`} className={`size-16 rounded-control border border-line object-cover ${skipArt ? "opacity-40" : ""}`} />
          )}
          <input ref={picker} type="file" accept={IMAGE_TYPES.join(",")} className="sr-only" aria-label="Choose a picture" onChange={(e) => void pick(e.target.files?.[0])} />
          <Button disabled={uploading} onClick={() => picker.current?.click()}>
            {uploading ? "Uploading…" : image ? "Replace picture" : art ? "Use a different picture" : "Add a picture"}
          </Button>
          {image && (
            <Button disabled={uploading} onClick={() => (URL.revokeObjectURL(image.preview), setImage(null))}>
              Remove
            </Button>
          )}
          {!image && art && (
            <Button onClick={() => setSkipArt(!skipArt)}>{skipArt ? "Use its artwork" : "No picture"}</Button>
          )}
        </div>
        {!image && art && (
          <p className="text-[11px] text-muted">{skipArt ? "No picture will be sent." : `The ${PICK_WORDS[opens as Exclude<Opens, "">].one}'s own artwork is used unless you change it.`}</p>
        )}
        <p className="text-[11px] text-muted">A wide picture works best (JPEG, PNG or WebP). Android shows it big in the notification. iPhones show it once they have the app version that supports pictures; older ones show only the text.</p>
      </div>
      <fieldset className="space-y-2 rounded-control border border-line p-3">
        <legend className="px-1 text-xs font-medium">Who gets it</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Phone" htmlFor={ids[4]!}>
            <Select id={ids[4]} className="w-full" value={platform} onChange={(e) => setPlatform(e.target.value)}>
              <option value="">Any phone</option>
              {PLATFORMS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Language" htmlFor={ids[5]!}>
            <Select id={ids[5]} className="w-full" value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="">Any language</option>
              {languages.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="How they listen" htmlFor={ids[6]!}>
            <Select id={ids[6]} className="w-full" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="">Anyone</option>
              {DISCOVERY_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <p className="text-xs text-muted" aria-live="polite" data-testid="reach">
          Reaches {reach} right now. Banned accounts and people who switched notifications off are left out. Language and listening style come from what listeners chose while setting up the app.
        </p>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-xs font-medium">When</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" className="accent-primary" name="when" checked={!later} onChange={() => setLater(false)} /> Send now
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" className="accent-primary" name="when" checked={later} onChange={() => setLater(true)} /> Schedule for a date and time
        </label>
        {later && (
          <Field label="Send at" htmlFor={ids[7]!} hint="In your own time zone.">
            <Input id={ids[7]} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </Field>
        )}
      </fieldset>
      {error && <ErrorBox error={error} />}
      <div className="flex items-center justify-end gap-3">
        {problem && (title || body) && <span className="mr-auto text-xs text-muted">{problem}</span>}
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!!problem || size.data?.devices === 0}>
          Review
        </Button>
      </div>
    </form>
  );
}
