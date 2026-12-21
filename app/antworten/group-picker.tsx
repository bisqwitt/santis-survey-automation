'use client';

import { useRouter } from 'next/navigation';

type GroupOption = {key:string;name:string;memberCount:number};

export default function EvaluationGroupPicker({groups,selected}:{groups:GroupOption[];selected:string}) {
  const router=useRouter();
  return <div className="evaluation-group-picker">
    <label>Gruppe<select key={selected} defaultValue={selected} onChange={event=>{
      router.push(`/antworten?gruppe=${encodeURIComponent(event.currentTarget.value)}`,{scroll:false});
    }}>
      {!selected && <option value="" disabled>Gruppe auswählen</option>}
      {groups.map(group=><option key={group.key} value={group.key}>{group.name} ({group.memberCount})</option>)}
    </select></label>
  </div>;
}
