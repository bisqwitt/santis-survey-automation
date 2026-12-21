'use client';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { logout } from './actions';

const links = [['/antworten','Umfrageauswertung'], ['/teilnehmer','Teilnehmende'], ['/gruppen','Gruppen'], ['/fragekatalog','Fragekatalog']];
export default function AdminNav() {
  const active = usePathname();
  if (active !== '/passwort' && !links.some(([href]) => href === active)) return <span>Projektwochen</span>;
  return <div className="admin-tools"><nav aria-label="Verwaltung">{links.map(([href,label])=>
    <Link key={href} href={href} aria-current={active===href?'page':undefined}>{label}</Link>
  )}</nav><div className="account">
    <button type="button" className="account-trigger secondary" aria-label="Einstellungen" title="Einstellungen" popoverTarget="account-options">
      <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 2h4l.6 3a7.5 7.5 0 0 1 1.4.6l2.5-1.7 2.6 2.6-1.7 2.5c.25.45.45.92.6 1.4l3 .6v2l-3 .6a7.5 7.5 0 0 1-.6 1.4l1.7 2.5-2.6 2.6-2.5-1.7a7.5 7.5 0 0 1-1.4.6l-.6 3h-4l-.6-3a7.5 7.5 0 0 1-1.4-.6l-2.5 1.7-2.6-2.6 1.7-2.5a7.5 7.5 0 0 1-.6-1.4L1 13v-2l3-.6a7.5 7.5 0 0 1 .6-1.4L2.9 6.5l2.6-2.6L8 5.6a7.5 7.5 0 0 1 1.4-.6L10 2Z"/>
        <circle cx="12" cy="12" r="3.25"/>
      </svg>
    </button>
    <div popover="auto" id="account-options" className="account-options">
      <Link href="/passwort" onClick={event=>event.currentTarget.parentElement?.hidePopover()}>Passwort ändern</Link>
      <form action={logout}><button>Abmelden</button></form>
    </div>
  </div></div>;
}
