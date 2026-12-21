import { requireAdmin } from '../actions';
import { db } from '../db';
import Link from 'next/link';
import { listEvaluationGroups, resolveEvaluationGroup } from '../group-data';
import { getGroupEvaluation } from '../evaluation';
import Results from '../results';
import EvaluationGroupPicker from './group-picker';

export default async function Answers({searchParams}:PageProps<'/antworten'>) {
  await requireAdmin();
  const {gruppe}=await searchParams;
  const groups=listEvaluationGroups(db());
  const selected=resolveEvaluationGroup(groups,gruppe);
  const heading=<div className="bar evaluation-heading"><h1>Umfrageauswertung</h1>
    {groups.length>0 && <EvaluationGroupPicker groups={groups} selected={selected?.key ?? ''}/>}</div>;

  if (!groups.length) return <>{heading}<section><p>Noch keine Gruppen oder Teilnehmenden vorhanden.</p><Link href="/gruppen">Gruppen verwalten</Link></section></>;
  if (!selected) return <>{heading}<section><p role="alert">Diese Gruppe ist nicht mehr verfügbar. Bitte wähle eine andere Gruppe.</p></section></>;

  const {total,completed,categories,catalogs,rows}=getGroupEvaluation(selected.id);
  return <>{heading}
    <section><Results groupName={selected.name} categories={categories} completed={completed.length} total={total}/></section>
    <section><h2>Einzelne Antworten</h2>{!completed.length && <p>Noch keine ausgefüllten Fragebögen.</p>}
      {completed.map(p=><details className="result-disclosure" key={p.token}><summary>{p.first} {p.last} · {p.email}</summary>
        {catalogs.get(p.catalog)!.map(c=><div key={c.title}><h3>{c.title}</h3><dl>
          {c.questions.map(q=><div key={q.id}><dt>{q.label}</dt><dd className="comment">{rows.get(p.token)?.[q.id] || 'Keine Antwort'}</dd></div>)}
        </dl></div>)}</details>)}</section>
  </>;
}
