'use client';

import { useRouter } from 'next/navigation';

export default function GroupFilter({groups,filter}:{groups:{id:number;name:string}[];filter:string}) {
  const router=useRouter();
  return <div className="participant-group-filter">
    <label>Gruppe<select key={filter} defaultValue={filter} onChange={event=>{
      const value=event.currentTarget.value;
      router.push(value ? `/teilnehmer?gruppe=${encodeURIComponent(value)}` : '/teilnehmer',{scroll:false});
    }}>
      <option value="">Alle Gruppen</option><option value="ohne">Ohne Gruppe</option>
      {groups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}
    </select></label>
  </div>;
}
