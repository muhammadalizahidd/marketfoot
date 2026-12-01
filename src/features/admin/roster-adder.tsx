"use client";

import { useActionState, useRef, useState } from "react";

import { Feedback } from "@/components/admin/client";
import { defaultRulesSettings } from "@/rules/settings";
import { addSeasonPlayer } from "./season-actions";

export type PlayerOption = { id: string; label: string; clubId: string | null; clubName: string | null; icon: string; owners?: number };

const positions = [["GK", "Gardien"], ["DF", "Défenseur"], ["MF", "Milieu"], ["FW", "Attaquant"]] as const;

/**
 * "Ajouter un joueur": search an existing player (move confirmation when he belongs to another team) or create a new one.
 * "Ajouter un nouveau joueur" is the first entry (client, 29 Nov) and opens a small form (first name, last name, position, value),
 * so it works even when nothing was typed; it used to do nothing silently in that case.
 */
export function RosterAdder({ seasonId, clubId, clubName, options, minValue = defaultRulesSettings.market.valueFloor }: { seasonId: string; clubId: string; clubName: string; options: PlayerOption[]; /** Barèmes market.valueFloor. */ minValue?: number }) {
  const [state, action] = useActionState(addSeasonPlayer, {});
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<PlayerOption | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const playerRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const createRef = useRef<HTMLDialogElement>(null);
  const matches = options.filter((option) => option.label.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 12);
  const typed = query.trim().replace(/\s+/g, " ");
  const [first, ...rest] = typed.split(" ");

  const submit = (playerId: string, confirmMove: boolean) => {
    if (playerRef.current) playerRef.current.value = playerId;
    if (confirmRef.current) confirmRef.current.value = confirmMove ? "true" : "";
    setOpen(false);
    formRef.current?.requestSubmit();
    setQuery("");
  };
  const pick = (option: PlayerOption) => {
    if (option.clubId && option.clubId !== clubId) { setPending(option); setOpen(false); dialogRef.current?.showModal(); return; }
    submit(option.id, false);
  };

  return (
    <div className="ad-menu" style={{ width: 340 }}>
      <form ref={formRef} action={action}>
        <input type="hidden" name="seasonId" value={seasonId} />
        <input type="hidden" name="clubId" value={clubId} />
        <input ref={playerRef} type="hidden" name="playerId" />
        <input ref={confirmRef} type="hidden" name="confirmMove" />
        <input className="ad-input ad-input--search" placeholder="Ajouter un joueur" value={query} aria-label="Ajouter un joueur" role="combobox" aria-expanded={open}
          onFocus={() => setOpen(true)} onChange={(event) => { setQuery(event.target.value); setOpen(true); }} onBlur={() => setTimeout(() => setOpen(false), 150)} />
        {open && (
          <div className="ad-menu-list" role="listbox">
            <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { setOpen(false); createRef.current?.showModal(); }}>
              <span>Ajouter un nouveau joueur{typed ? ` « ${typed} »` : ""}</span><em>+</em>
            </button>
            {matches.map((option) => (
              <button type="button" key={option.id} role="option" aria-selected="false" onMouseDown={(event) => event.preventDefault()} onClick={() => pick(option)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="ad-crest" src={option.icon} alt="" /><span>{option.label}</span><em>+</em>
              </button>
            ))}
          </div>
        )}
        <Feedback state={state} />
      </form>

      <dialog ref={dialogRef} className="ad-dialog ad-dialog--sm" aria-label="Confirmation du déplacement">
        <div className="ad-dialog-body">
          <p className="ad-confirm-text">Êtes-vous sûr de vouloir déplacer<br /><b>{pending?.label} [{pending?.clubName}]</b><br />vers [{clubName}]</p>
          {(pending?.owners ?? 0) > 0 && <p className="ad-note ad-note--warn" style={{ margin: 0, fontSize: 13 }}>Ce joueur est dans l’effectif de {pending!.owners} manager{pending!.owners! > 1 ? "s" : ""} : il change aussi de club chez eux (un manager peut alors dépasser 4 joueurs du même club). Les journées passées ne changent pas.</p>}
          <div className="ad-confirm-actions">
            <button type="button" className="ad-btn ad-btn--ghost" onClick={() => { dialogRef.current?.close(); setPending(null); }}>Annuler</button>
            <button type="button" className="ad-btn" onClick={() => { dialogRef.current?.close(); if (pending) submit(pending.id, true); setPending(null); }}>Confirmer</button>
          </div>
        </div>
      </dialog>

      <dialog ref={createRef} className="ad-dialog ad-dialog--sm" aria-label="Nouveau joueur">
        {/* Keyed on the typed text so the fields start from what was typed in the search box. */}
        <form key={typed} action={(data) => { createRef.current?.close(); setQuery(""); action(data); }} className="ad-dialog-body">
          <h2 style={{ fontSize: 18, fontWeight: 600 }}>Nouveau joueur · {clubName}</h2>
          <input type="hidden" name="seasonId" value={seasonId} />
          <input type="hidden" name="clubId" value={clubId} />
          <input type="hidden" name="playerId" value="__new__" />
          <label className="ad-field"><span>Prénom</span><input className="ad-input" name="newFirstName" defaultValue={rest.length ? first : ""} maxLength={60} /></label>
          <label className="ad-field"><span>Nom</span><input className="ad-input" name="newLastName" defaultValue={rest.length ? rest.join(" ") : first ?? ""} required minLength={1} maxLength={60} /></label>
          <div className="ad-form-row">
            <label className="ad-field"><span>Poste</span><select className="ad-select" name="newPosition" defaultValue="MF">{positions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="ad-field"><span>Valeur (€)</span><input className="ad-input" type="number" name="newValue" min={minValue} step="any" defaultValue={minValue} required /></label>
          </div>
          <div className="ad-confirm-actions">
            <button type="button" className="ad-btn ad-btn--ghost" onClick={() => createRef.current?.close()}>Annuler</button>
            <button type="submit" className="ad-btn">Ajouter</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
