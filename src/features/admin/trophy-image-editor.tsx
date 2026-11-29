"use client";

import { useActionState, useEffect, useRef } from "react";

import { flash } from "@/components/admin/flash";
import { resetTrophyImage, uploadTrophyImage } from "./baremes-actions";

/** One trophy image in Barèmes → Palmarès: click to pick a new image (uploaded at once), "Image d’origine" to undo. */
export function TrophyImageEditor({ trophyKey, src, label, custom }: { trophyKey: string; src: string; label: string; custom: boolean }) {
  const [uploadState, upload, uploading] = useActionState(uploadTrophyImage, {});
  const [resetState, reset, resetting] = useActionState(resetTrophyImage, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => { const s = uploadState; if (s.error) flash(s.error, "err"); else if (s.success) flash(s.success, "ok"); }, [uploadState]);
  useEffect(() => { const s = resetState; if (s.error) flash(s.error, "err"); else if (s.success) flash(s.success, "ok"); }, [resetState]);
  return (
    <div className="ad-trophy-edit">
      <form ref={formRef} action={upload}>
        <input type="hidden" name="key" value={trophyKey} />
        <label className="ad-trophy-pick" title={`Changer l’image : ${label}`} aria-busy={uploading}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={label} width={44} height={44} />
          <span>{uploading ? "Envoi…" : "Changer"}</span>
          <input type="file" name="image" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={() => formRef.current?.requestSubmit()} />
        </label>
      </form>
      {custom && (
        <form action={reset}>
          <input type="hidden" name="key" value={trophyKey} />
          <button type="submit" className="ad-link-btn" disabled={resetting}>Image d’origine</button>
        </form>
      )}
    </div>
  );
}
