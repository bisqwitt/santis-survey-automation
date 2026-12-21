'use client';
import { useState } from 'react';
import type { Distribution, QuestionResult, ResultCategory, TextResult } from './result-data';

const chartColors = ['#062744', '#26649a', '#7899bc', '#4489aa', '#afc9de', '#445c79'];
function color(index: number) { return chartColors[index % chartColors.length]; }

function Chart({question, pie}:{question:Distribution;pie:boolean}) {
  const total=question.options.reduce((n,o)=>n+o.count,0);
  const colors=question.options.map((o,i)=>{
    const start=question.options.slice(0,i).reduce((n,item)=>n+item.count,0)*100/(total || 1);
    const position=start+100*o.count/(total || 1);
    return color(i)+' '+start+'% '+position+'%';
  });
  return <div className="chart"><h4>{question.label}</h4>{question.historical && <small style={{ color: "#a32128" }}>Frühere Fragefassung · </small>}<small>{total} {total===1 ? "Antwort":"Antworten"}</small>
    {total>0 && (pie ? <div aria-hidden className="pie" style={{background:'conic-gradient('+colors.join(',')+')'}}/> :
      <div className="columns" aria-hidden>{question.options.map((o,i)=><div key={o.label} className="bar-column">
        <span style={{height:(100*o.count/total)+'%',background:color(i)}}/></div>)}</div>)}
    <ul>{question.options.map((o,i)=><li key={o.label}><i style={{background:color(i)}}/>{o.label} · <b>{o.count}</b></li>)}</ul>
  </div>;
}

function TextAnswers({question}:{question:TextResult}) {
  const total=question.answers.length;
  return <div className="chart text-result">
    <h4>{question.label}</h4>
    <div className="text-result-meta">
      {question.historical && <small style={{color:'#a32128'}}>Frühere Fragefassung</small>}
      <small>{total} {total===1 ? 'Freitextantwort' : 'Freitextantworten'}</small>
      {question.skipped>0 && <small>{question.skipped} ohne Antwort</small>}
    </div>
    {total>0 ? <ul className="text-answer-list">{question.answers.map((answer,index)=><li className="comment" key={index}>{answer}</li>)}</ul>
      : <p className="text-result-empty">Keine Freitextantworten abgegeben.</p>}
  </div>;
}

function Question({question,pie}:{question:QuestionResult;pie:boolean}) {
  return question.kind==='choice' ? <Chart question={question} pie={pie}/> : <TextAnswers question={question}/>;
}

export default function Results({groupName,categories,completed,total}:{groupName:string;categories:ResultCategory[];completed:number;total:number}) {
  const [pie,setPie]=useState(true);
  const [exporting,setExporting]=useState(false);
  const [exportError,setExportError]=useState(false);
  async function exportPdf() {
    setExporting(true);
    setExportError(false);
    try {
      const {downloadGroupReport}=await import('./report-pdf');
      await downloadGroupReport({groupName,categories,completed,total,pie});
    } catch (error) {
      console.error('PDF export failed',error);
      setExportError(true);
    } finally { setExporting(false); }
  }
  const hasCharts=categories.some(category=>category.questions.some(question=>question.kind==='choice'));
  return <><div className="stats-heading">
    <div><h2>{groupName}</h2><p>{completed} von {total} Teilnehmenden haben geantwortet.</p></div>
    <div className="evaluation-tools">
    {hasCharts && <div className="chart-switch" role="group" aria-label="Diagrammtyp">
      <button type="button" aria-label="Kreisdiagramm" aria-pressed={pie} onClick={()=>setPie(true)}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2v8h8a8 8 0 1 1-8-8Z"/><path d="M13 2.5a7 7 0 0 1 4.5 4.5H13Z"/></svg>Kreis
      </button>
      <button type="button" aria-label="Säulendiagramm" aria-pressed={!pie} onClick={()=>setPie(false)}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 11h4v7H2zm6-8h4v15H8zm6 4h4v11h-4z"/></svg>Säulen
      </button>
    </div>}
    <button type="button" className="report-download" disabled={exporting} onClick={exportPdf}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></svg>
      {exporting?'PDF wird erstellt…':'PDF herunterladen'}
    </button>
    {exportError && <p className="report-error" role="alert">PDF konnte nicht erstellt werden. Bitte erneut versuchen.</p>}
    </div>
    </div>
    {!categories.length && <p>Noch keine Antworten vorhanden.</p>}
    {categories.map(g=>{
      const current=g.questions.filter(q=>!q.historical);
      const earlier=g.questions.filter(q=>q.historical);
      return <details className="result-disclosure" key={g.title}><summary>{g.title}</summary>
        {current.map(q=><Question key={q.id} question={q} pie={pie}/>)}
        {earlier.length>0 && <details className="result-disclosure"><summary>Frühere Fragefassungen ({earlier.length})</summary>
          {earlier.map(q=><Question key={q.id} question={q} pie={pie}/>)}
        </details>}
      </details>;
    })}</>;
}
