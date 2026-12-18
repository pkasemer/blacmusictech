"use client";

import { useRef, useState } from "react";
import { ApiError, apiUpload } from "@/lib/api";
import { IMAGE_TYPES, imageProblem } from "@/lib/notifications";
import type { UploadedImage } from "@/lib/types";
import { Button } from "./ui";

export interface ChosenImage {
  id: string;
  /** a local address of the chosen file, for showing it before it is saved */
  preview: string;
}

/**
 * Upload a picture of your own. Until one is chosen, `fallback` (the usual picture, for example the release's cover)
 * is what listeners will see; the note under the buttons says so.
 */
export function ImagePicker({
  value,
  onChange,
  fallbackUrl,
  fallbackNote,
  hint,
}: {
  value: ChosenImage | null;
  onChange: (v: ChosenImage | null) => void;
  /** the picture used when none is chosen, if there is one */
  fallbackUrl?: string;
  fallbackNote?: string;
  hint?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pick(file: File | undefined) {
    if (!file) return;
    const bad = imageProblem(file);
    if (bad) return setError(bad);
    setError("");
    setBusy(true);
    try {
      const img = await apiUpload<UploadedImage>("/api/images?purpose=cover", file);
      if (img.status !== "ready") throw new ApiError(0, "not_ready", "The picture was not accepted.");
      if (value) URL.revokeObjectURL(value.preview);
      onChange({ id: img.id, preview: URL.createObjectURL(file) });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not upload the picture.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const shown = value?.preview ?? fallbackUrl ?? "";
  return (
    <div className="space-y-1.5">
      <span className="block text-xs font-medium text-ink">Picture</span>
      <div className="flex flex-wrap items-center gap-3">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview, or the API's own media host
          <img src={shown} alt={value ? "Chosen picture" : "Current picture"} className={`size-16 rounded-control border border-line object-cover ${value ? "" : "opacity-80"}`} />
        ) : (
          <span className="flex size-16 items-center justify-center rounded-control border border-line bg-sunken text-[10px] text-faint">No picture</span>
        )}
        <input ref={input} type="file" accept={IMAGE_TYPES.join(",")} className="sr-only" aria-label="Choose a picture" onChange={(e) => void pick(e.target.files?.[0])} />
        <Button disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Uploading…" : value ? "Replace picture" : fallbackUrl ? "Upload a different picture" : "Upload a picture"}
        </Button>
        {value && (
          <Button disabled={busy} onClick={() => (URL.revokeObjectURL(value.preview), onChange(null))}>
            Remove
          </Button>
        )}
      </div>
      {!value && fallbackNote && <p className="text-[11px] text-muted">{fallbackNote}</p>}
      {hint && <p className="text-[11px] text-muted">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}
