"use client";

import { useId, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Modal } from "@/components/Dialogs";
import { IPlus } from "@/components/icons";
import { ImagePicker, type ChosenImage } from "@/components/ImagePicker";
import { NotificationTarget } from "@/components/NotificationTarget";
import { useToast } from "@/components/Shell";
import { Badge, Button, Empty, ErrorBox, Field, Input, Loading, PageHeader, Select, Table, Td, Textarea, Th } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { homeError, placeLabel, toInstant, toLocalBox, type Banner } from "@/lib/home";
import type { PickItem } from "@/lib/notifications";
import { useApi } from "@/lib/useApi";

const LINKS = [
  { value: "", label: "Nothing (not tappable)" },
  { value: "release", label: "A release" },
  { value: "artist", label: "An artist" },
  { value: "playlist", label: "A playlist" },
  { value: "track", label: "A song" },
];
const PLACES = [
  { value: "home", label: "Home" },
  { value: "search", label: "Search" },
];
/** the server keeps a release as "album" */
const linkType = (t: string) => (t === "album" ? "release" : t);

function BannerForm({ banner, onDone, onClose }: { banner: Banner | null; onDone: () => void; onClose: () => void }) {
  const toast = useToast();
  const [slot, setSlot] = useState(banner?.slot === "search" ? "search" : "home");
  const [title, setTitle] = useState(banner?.title ?? "");
  const [body, setBody] = useState(banner?.body ?? "");
  const [type, setType] = useState(linkType(banner?.type ?? ""));
  // an existing link is shown by its id until the person picks something else
  const [item, setItem] = useState<PickItem | null>(banner?.linkId ? { id: banner.linkId, label: "Current link", sub: linkType(banner.type) } : null);
  const linkId = item?.id ?? "";
  const [image, setImage] = useState<ChosenImage | null>(null);
  const [platform, setPlatform] = useState(banner?.audience.platform ?? "");
  const [language, setLanguage] = useState(banner?.audience.language ?? "");
  const [starts, setStarts] = useState(toLocalBox(banner?.startsAt));
  const [ends, setEnds] = useState(toLocalBox(banner?.endsAt));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ids = [useId(), useId(), useId(), useId(), useId(), useId(), useId(), useId()];

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || (type && !linkId) || busy) return;
    setBusy(true);
    setError("");
    const audience = { ...(platform ? { platform } : {}), ...(language.trim() ? { language: language.trim() } : {}) };
    try {
      if (banner) {
        await api(`/banners/${banner.id}`, {
          method: "PATCH",
          body: { slot, title: title.trim(), body: body.trim(), audience, ...(image ? { imageId: image.id } : {}), ...(starts ? { startsAt: toInstant(starts) } : {}), ...(ends ? { endsAt: toInstant(ends) } : { clearEnd: true }), ...(type ? { deepLink: { type, id: linkId } } : { clearLink: true }) },
        });
      } else {
        await api("/banners", { method: "POST", body: { title: title.trim(), ...(body.trim() ? { body: body.trim() } : {}), slot, audience, ...(image ? { imageId: image.id } : {}), ...(starts ? { startsAt: toInstant(starts) } : {}), ...(ends ? { endsAt: toInstant(ends) } : {}), ...(type ? { deepLink: { type, id: linkId } } : {}) } });
      }
      toast(banner ? "Banner saved" : "Banner created");
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? homeError(err.code, err.message) : "Could not save.");
      setBusy(false);
    }
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field label="Where" htmlFor={ids[7]} hint="Each place shows one banner at a time, separately from the other.">
        <Select id={ids[7]} className="w-full" value={slot} onChange={(e) => setSlot(e.target.value)}>
          {PLACES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Title" htmlFor={ids[0]}>
        <Input id={ids[0]} value={title} maxLength={80} autoFocus onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="Text (optional)" htmlFor={ids[1]}>
        <Textarea id={ids[1]} rows={2} maxLength={200} value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>
      <ImagePicker
        value={image}
        onChange={setImage}
        fallbackUrl={banner?.imageUrl || undefined}
        fallbackNote={banner?.imageUrl ? "The current picture stays unless you upload another." : "Without a picture the banner shows only its words."}
        hint="A wide picture works best (JPEG, PNG or WebP, up to 10 MB)."
      />
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <Field label="Tapping it opens" htmlFor={ids[2]}>
          <Select id={ids[2]} className="w-full" value={type} onChange={(e) => (setType(e.target.value), setItem(null))}>
            {LINKS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </Select>
        </Field>
        {type && (
          <div>
            <span className="mb-1 block text-xs font-medium text-ink">Which one</span>
            <NotificationTarget key={type} type={type === "release" ? "album" : (type as "artist" | "playlist" | "track")} value={item} onChange={setItem} />
          </div>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Shows from (optional)" htmlFor={ids[4]}>
          <Input id={ids[4]} type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} />
        </Field>
        <Field label="Until (optional)" htmlFor={ids[5]}>
          <Input id={ids[5]} type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} />
        </Field>
        <Field label="Phone (optional)" htmlFor={ids[6]} hint="Empty: everyone.">
          <Select id={ids[6]} className="w-full" value={platform} onChange={(e) => setPlatform(e.target.value)}>
            <option value="">Android and iPhone</option>
            <option value="android">Android only</option>
            <option value="ios">iPhone only</option>
          </Select>
        </Field>
        <Field label="Language (optional)" hint="For example luganda. Empty: everyone.">
          <Input aria-label="Language" value={language} onChange={(e) => setLanguage(e.target.value)} />
        </Field>
      </div>
      <p className="text-xs text-muted">Only one banner is on show at a time in each place. The app asks the server, which has already filtered by phone and language.</p>
      {error && <ErrorBox error={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!title.trim() || (!!type && !linkId) || busy}>
          {busy ? "Saving…" : banner ? "Save" : "Create banner"}
        </Button>
      </div>
    </form>
  );
}

export default function BannersPage() {
  const toast = useToast();
  const q = useApi<{ banners: Banner[] }>("/banners");
  const [editing, setEditing] = useState<Banner | "new" | null>(null);
  const [removing, setRemoving] = useState<Banner | null>(null);
  const banners = q.data?.banners ?? [];

  return (
    <>
      <PageHeader
        title="Banners"
        subtitle="A message at the top of the app's Home or Search. Each place shows one banner at a time."
        actions={
          <Button variant="primary" onClick={() => setEditing("new")}>
            <IPlus size={14} /> New banner
          </Button>
        }
      />
      {q.error ? (
        q.error.code === "not_available" || q.error.status === 404 ? (
          <Empty>The server has no banners yet. It needs the latest Backend update.</Empty>
        ) : (
          <ErrorBox error={q.error} onRetry={q.reload} />
        )
      ) : !q.data ? (
        <Loading />
      ) : banners.length === 0 ? (
        <Empty>No banners yet.</Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Banner</Th>
              <Th>Where</Th>
              <Th>State</Th>
              <Th>Shows</Th>
              <Th>For</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {banners.map((b) => (
              <tr key={b.id} className="hover:bg-sunken/50">
                <Td>
                  <div className="flex items-center gap-3">
                    {b.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element -- the picture comes from the API's own media host
                      <img src={b.imageUrl} alt="" className="size-10 shrink-0 rounded-control border border-line object-cover" />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium">{b.title}</div>
                      {b.body && <div className="max-w-xs truncate text-xs text-muted">{b.body}</div>}
                    </div>
                  </div>
                </Td>
                <Td>
                  <Badge tone={b.slot === "search" ? "purple" : "gray"}>{placeLabel(b.slot)}</Badge>
                </Td>
                <Td>{b.active ? <Badge tone="green">On show</Badge> : <Badge>Not showing</Badge>}</Td>
                <Td className="text-sm text-muted">
                  {b.startsAt ? `From ${fmtDateTime(b.startsAt)}` : "Now"}
                  {b.endsAt ? ` until ${fmtDateTime(b.endsAt)}` : ""}
                </Td>
                <Td className="text-sm text-muted">{[b.audience.platform, b.audience.language].filter(Boolean).join(", ") || "Everyone"}</Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button small onClick={() => setEditing(b)}>
                      Edit
                    </Button>
                    <Button small variant="ghost" aria-label={`Delete ${b.title}`} onClick={() => setRemoving(b)}>
                      Delete
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Modal open={!!editing} title={editing === "new" ? "New banner" : "Edit banner"} onClose={() => setEditing(null)} wide>
        {editing && <BannerForm banner={editing === "new" ? null : editing} onDone={q.reload} onClose={() => setEditing(null)} />}
      </Modal>
      <ConfirmDialog
        open={!!removing}
        title={`Delete “${removing?.title ?? ""}”?`}
        description="It stops showing at once and cannot be brought back."
        confirmLabel="Delete"
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return;
          await api(`/banners/${removing.id}`, { method: "DELETE" });
          toast("Banner deleted");
          q.reload();
        }}
      />
    </>
  );
}
