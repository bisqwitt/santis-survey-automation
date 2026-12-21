import { currentVersion, getCatalog } from './catalog';
import { db } from './db';
import { listGroupParticipants } from './group-data';
import { aggregateResults, type Answers } from './result-data';

// One source for the selected group's statistics and individual answers, also
// suitable for generating the group's report without querying other groups.
export function getGroupEvaluation(groupId:number|null) {
  const people=listGroupParticipants(db(),groupId);
  const completed=people.filter(p=>p.answers!==null);
  const latest=currentVersion();
  const versions=[...new Set([latest,...completed.map(p=>p.catalog)])].sort((a,b)=>b-a);
  const catalogs=new Map(versions.map(id=>[id,getCatalog(id)]));
  const rows=new Map(completed.map(p=>[p.token,JSON.parse(p.answers!) as Answers]));
  const categories=aggregateResults(catalogs,completed.map(p=>({catalog:p.catalog,answers:rows.get(p.token)!})),latest);
  return {total:people.length,completed,categories,catalogs,rows};
}
