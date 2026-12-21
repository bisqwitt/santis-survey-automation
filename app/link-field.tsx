'use client';
import { useEffect, useRef, useState } from 'react';

function copySelection(url: string, container: HTMLElement) {
  const previousFocus = document.activeElement;
  const field = document.createElement('textarea');
  field.value = url;
  field.readOnly = true;
  field.style.cssText = 'position:fixed;left:-9999px;top:0';
  container.appendChild(field);
  try {
    field.focus({preventScroll:true});
    field.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    if (previousFocus instanceof HTMLElement) previousFocus.focus({preventScroll:true});
    field.remove();
  }
}

export default function LinkField({token}:{token:string}) {
  const [copied,setCopied]=useState(false);
  const [manualLink,setManualLink]=useState('');
  const container = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (manualLink) dialog.current?.showModal();
  }, [manualLink]);
  const copyState = useRef({generation: 0, feedbackTimer: null as number | null});
  useEffect(() => {
    const state = copyState.current;
    return () => {
      state.generation++;
      if (state.feedbackTimer !== null) window.clearTimeout(state.feedbackTimer);
    };
  }, []);
  async function copy() {
    const state = copyState.current;
    const attempt = ++state.generation;
    if (state.feedbackTimer !== null) window.clearTimeout(state.feedbackTimer);
    setCopied(false);
    const url=new URL('/umfrage/'+token,window.location.origin).href;
    let success = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        success = true;
      } catch {
        // Try copying a selection if clipboard access was denied.
      }
    }
    if (attempt !== state.generation) return;
    if (!success && container.current) success = copySelection(url, container.current);
    setCopied(success);
    setManualLink(success ? '' : url);
    if (success) state.feedbackTimer = window.setTimeout(() => setCopied(false), 1800);
  }
  return <div className="copy-invitation" ref={container}>
    <button className={'copy-link-button'+(copied?' is-copied':'')} type="button" onClick={copy}
      aria-label="Link kopieren" title={copied?'Link kopiert':'Link kopieren'}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {copied ? <path d="m5 12 4 4L19 6"/> : <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.72"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.72-1.72"/></>}
      </svg>
    </button>
    <span className="copy-link-message" role="status">{copied?'Link kopiert':''}</span>
    {manualLink && <dialog ref={dialog} className="manual-copy-dialog" aria-label="Umfragelink kopieren"
      onClose={() => setManualLink('')}>
      <h2>Umfragelink kopieren</h2>
      <p>Der Link ist markiert. Kopiere ihn mit der Kopierfunktion deines Geräts.</p>
      <input aria-label="Persönlicher Umfragelink" autoFocus readOnly value={manualLink}
        onFocus={event => event.currentTarget.select()}/>
      <div><button type="button" onClick={() => dialog.current?.close()}>Schliessen</button></div>
    </dialog>}
  </div>;
}
