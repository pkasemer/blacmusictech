"use client";

import { useState } from "react";
import type { ReleaseRow } from "@/lib/types";
import { CoverUpload } from "./CoverUpload";
import { Modal } from "./Dialogs";
import { IImage } from "./icons";
import { Button, cx } from "./ui";

/** A release's artwork in a list. Selecting it adds, replaces or removes the cover without leaving the list. */
export function ReleaseArt({ r, onChanged }: { r: Pick<ReleaseRow, "id" | "title" | "coverUrl">; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  // the list is read again after a change; until it has been, the picture shown here may be the old one
  const label = r.coverUrl ? `Change the artwork of ${r.title}` : `Add artwork to ${r.title}`;
  return (
    <>
      <button type="button" aria-label={label} title={label} onClick={() => setOpen(true)} className={cx("flex size-12 shrink-0 flex-col items-center justify-center overflow-hidden rounded-control border bg-sunken text-[10px] leading-tight text-muted hover:border-primary", r.coverUrl ? "border-line" : "border-dashed border-line")}>
        {r.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- the image comes from the API's own media host
          <img src={r.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <>
            <IImage size={16} className="text-faint" />
            Add
          </>
        )}
      </button>
      <Modal open={open} title={`Artwork of "${r.title}"`} onClose={() => setOpen(false)}>
        {open && (
          <div className="space-y-4">
            <CoverUpload target={`/releases/${r.id}`} coverUrl={r.coverUrl} label="Cover" onChanged={onChanged} />
            <div className="flex justify-end">
              <Button onClick={() => setOpen(false)}>Done</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
