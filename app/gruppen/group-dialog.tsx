'use client';

import { useId, useRef } from 'react';
import { deleteGroup, saveGroup } from '../actions';

type Group = {id: number; name: string};
type Props = {mode: 'create'; group?: undefined} | {mode: 'edit' | 'delete'; group: Group};

export default function GroupDialog({mode,group}: Props) {
  const dialog=useRef<HTMLDialogElement>(null);
  const form=useRef<HTMLFormElement>(null);
  const title=useId();
  const label=mode==='create' ? 'Gruppe erfassen' : mode==='edit' ? 'Gruppe bearbeiten' : 'Gruppe löschen';
  function open() {
    form.current?.reset();
    dialog.current?.showModal();
  }
  function close() { dialog.current?.close(); }

  return <>
    {mode==='create' ? <button type="button" onClick={open}>+ Gruppe erfassen</button>
      : <button type="button" className={(mode==='edit'?'secondary':'delete-trigger')+' action-icon'}
        onClick={open} title={label} aria-label={`${group.name}: ${label}`}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d={mode==='edit'
          ? 'm15 5 4 4M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15z'
          : 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'}/></svg>
      </button>}
    <dialog className="delete-dialog edit-dialog group-dialog" ref={dialog} aria-labelledby={title}>
      <h2 id={title}>{mode==='delete' ? 'Gruppe löschen?' : label}</h2>
      {mode==='delete' ? <>
        <p><strong>{group.name}</strong></p>
        <p>Alle Teilnehmenden dieser Gruppe bleiben mit ihren Einladungslinks und Antworten erhalten. Sie sind danach keiner Gruppe zugeordnet.</p>
        <form ref={form} action={deleteGroup.bind(null,group.id)}>
          <div className="edit-controls"><button autoFocus type="button" className="secondary" onClick={close}>Abbrechen</button>
            <button className="delete-submit" name="confirm" value="yes">Gruppe löschen</button></div>
        </form>
      </> : <form ref={form} action={saveGroup.bind(null,group?.id ?? null)} onSubmit={close}>
        <label>Gruppenname<input name="name" required maxLength={100} defaultValue={group?.name}/></label>
        <div className="edit-controls"><button type="button" className="secondary" onClick={close}>Abbrechen</button>
          <button>{mode==='create'?'Gruppe erfassen':'Speichern'}</button></div>
      </form>}
    </dialog>
  </>;
}
