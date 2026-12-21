import Link from 'next/link';
import { requireAdmin } from '../actions';
import { db } from '../db';
import { listGroups } from '../group-data';
import GroupDialog from './group-dialog';

export default async function Groups({searchParams}:PageProps<'/gruppen'>) {
  await requireAdmin();
  const {fehler}=await searchParams;
  const database=db();
  const groups=listGroups(database);
  const unassigned=Number(database.prepare('SELECT count(*) AS count FROM participants WHERE group_id IS NULL').get()?.count ?? 0);
  const error=fehler==='duplicate' ? 'Eine Gruppe mit diesem Namen existiert bereits.'
    : fehler==='missing' ? 'Diese Gruppe existiert nicht mehr.' : fehler ? 'Bitte gib einen gültigen Gruppennamen ein.' : '';

  return <>
    <div className="bar"><h1>Gruppenverwaltung</h1><GroupDialog mode="create"/></div>
    {error && <p role="alert">{error}</p>}
    <section className="group-list">
      <div className="bar group-list-heading"><h2>Gruppen</h2><Link href="/teilnehmer?gruppe=ohne">{unassigned} ohne Gruppe</Link></div>
      {groups.length===0 ? <p>Noch keine Gruppen erfasst.</p> : <>
        <div className="group-list-head" aria-hidden="true"><span>Gruppenname</span><span>Teilnehmende</span><span>Aktionen</span></div>
        {groups.map(group=><div className="group-list-row" key={group.id}>
          <strong>{group.name}</strong>
          <Link href={`/teilnehmer?gruppe=${group.id}`} aria-label={`Teilnehmende der Gruppe ${group.name} anzeigen`} className="group-member-count">
            {group.memberCount} {group.memberCount===1?'Person':'Personen'}
          </Link>
          <div className="group-actions"><GroupDialog mode="edit" group={group}/><GroupDialog mode="delete" group={group}/></div>
        </div>)}
      </>}
    </section>
  </>;
}
