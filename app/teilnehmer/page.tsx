import { requireAdmin } from '../actions';
import { db } from '../db';
import { listGroups } from '../group-data';

import DeleteButton from './delete-button';
import ParticipantDialog from './participant-dialog';
import InvitationDialog from './invitation-dialog';
import { mailConfig } from '../mail-config';
import Selection from './selection';
import LinkField from '../link-field';
import GroupFilter from './group-filter';
type Group = {id:number;name:string};
type Person = {first:string;last:string;email:string;token:string;answered:number;group_id:number|null;group_name:string|null};
function PersonFields({person,groups,defaultGroup}:{person?:Person;groups:Group[];defaultGroup?:number}) {
  return <><label>Vorname<input name="first" required maxLength={100} defaultValue={person?.first}/></label>
    <label>Name<input name="last" required maxLength={100} defaultValue={person?.last}/></label>
    <label>E-Mail<input type="email" name="email" required maxLength={254} defaultValue={person?.email}/></label>
    <label>Gruppe<select name="group" defaultValue={person ? person.group_id ?? '' : defaultGroup ?? ''}>
      <option value="">Ohne Gruppe</option>{groups.map(group=><option value={group.id} key={group.id}>{group.name}</option>)}
    </select></label></>;
}

export default async function Participants({searchParams}:PageProps<'/teilnehmer'>) {
  await requireAdmin();
  const {fehler,gruppe}=await searchParams;
  const database=db();
  const groups=listGroups(database);
  const filter=typeof gruppe==='string' && (gruppe==='ohne' || groups.some(group=>String(group.id)===gruppe)) ? gruppe : '';
  const allPeople=database.prepare(`SELECT p.token,p.first,p.last,p.email,p.answers IS NOT NULL AS answered,p.group_id,g.name AS group_name
    FROM participants p LEFT JOIN participant_groups g ON p.group_id=g.id ORDER BY p.rowid DESC`).all() as Person[];
  const people=filter==='ohne' ? allPeople.filter(p=>p.group_id===null) : filter ? allPeople.filter(p=>String(p.group_id)===filter) : allPeople;
  const completed = people.filter(person => person.answered).length;
  const recipients = people
    .filter(person => !person.answered)
    .map(({ token, first, last, email }) => ({ token, first, last, email }));
  return <><div className="bar"><h1>Teilnehmerverwaltung</h1><div className="edit-controls"><InvitationDialog people={recipients} ready={!!mailConfig()}/><ParticipantDialog><PersonFields groups={groups} defaultGroup={filter && filter!=='ohne' ? Number(filter) : undefined}/></ParticipantDialog></div></div>
    {fehler && <p role="alert">{fehler==='gruppe'?'Die gewählte Gruppe oder der Teilnehmer existiert nicht mehr. Bitte aktualisiere die Auswahl.':'Bitte prüfe die Teilnehmerangaben.'}</p>}
    <section className="participant-list"><div className="bar participant-list-heading"><h2>Teilnehmerliste</h2>
      <GroupFilter groups={groups} filter={filter}/>
    </div>{people.length > 0 && <p className="list-counts">{people.length} insgesamt · {people.length - completed} offen · {completed} abgeschlossen</p>}{!people.length && <p>{filter?'Keine Teilnehmenden in dieser Auswahl.':'Noch keine Teilnehmenden erfasst.'}</p>}
      {people.length>0 && <Selection key={filter} people={people.map(p=>({token:p.token,name:p.first+' '+p.last}))}>{people.map(p=><div key={p.token} className="person-card">
        <div className="person-heading">
          <strong className="person-name">{p.first} {p.last}</strong><span className="person-email">{p.email}</span>
          <span className={'person-group'+(p.group_id===null?' is-unassigned':'')}>{p.group_name ?? 'Ohne Gruppe'}</span>
          <div className="person-actions">
            <span className={p.answered ? 'person-status is-complete' : 'person-status'}>{p.answered ? 'Abgeschlossen' : 'Offen'}</span>
            {!p.answered && <LinkField token={p.token}/>}
          </div>
        <div className="person-edit edit-controls">
        <ParticipantDialog token={p.token}><PersonFields person={p} groups={groups}/></ParticipantDialog>
        <DeleteButton token={p.token} name={p.first+' '+p.last}/>
      </div></div></div>)}</Selection>}</section>
</>;
}
