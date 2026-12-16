"use client";

import { useState } from "react";
import { Button, Empty, ErrorBox, Loading, SearchField } from "@/components/ui";
import { MIN_SEARCH_LETTERS, PICK_WORDS, pickItems, pickPath, type Opens, type PickItem } from "@/lib/notifications";
import { useApi, useDebounced } from "@/lib/useApi";

type Kind = Exclude<Opens, "">;

/**
 * Chooses the release, artist, playlist or song a notification opens, from a list that can be searched, so nobody has
 * to find and paste an id. Only things the app can open are offered.
 */
export function NotificationTarget({ type, value, onChange }: { type: Kind; value: PickItem | null; onChange: (item: PickItem | null) => void }) {
  const words = PICK_WORDS[type];
  const [typed, setTyped] = useState("");
  const term = useDebounced(typed.trim());
  const path = value ? null : pickPath(type, term);
  const found = useApi<Record<string, never>>(path);
  const items = pickItems(type, found.data);

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-control border border-line bg-sunken/50 px-3 py-2" data-testid="chosen">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{value.label}</div>
          <div className="truncate text-[11px] text-muted">
            {value.sub} · {value.id}
          </div>
        </div>
        <Button small onClick={() => onChange(null)} aria-label={`Choose a different ${words.one}`}>
          Change
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <SearchField aria-label={`Search for the ${words.one}`} placeholder={words.search} value={typed} onChange={(e) => setTyped(e.target.value)} />
      {path === null ? (
        <p className="py-4 text-center text-xs text-muted">Type at least {MIN_SEARCH_LETTERS} letters to find a {words.one}.</p>
      ) : found.error && !found.data ? (
        <ErrorBox error={found.error} onRetry={found.reload} />
      ) : !found.data ? (
        <Loading rows={3} />
      ) : items.length === 0 ? (
        <Empty>{words.none}</Empty>
      ) : (
        <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-control border border-line" aria-label={`${words.one} results`}>
          {items.map((i) => (
            <li key={i.id}>
              <button type="button" className="block w-full px-3 py-2 text-left hover:bg-sunken/60 focus:bg-sunken/60 focus:outline-none" onClick={() => onChange(i)}>
                <span className="block truncate text-sm font-medium">{i.label}</span>
                <span className="block truncate text-[11px] text-muted">{i.sub}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
