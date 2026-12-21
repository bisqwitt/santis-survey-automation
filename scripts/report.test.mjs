import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutReport, reportFilename, wrapText, PAGE_HEIGHT, PAGE_WIDTH } from '../app/report-layout.ts';
import { createImagePdf } from '../app/pdf-document.ts';
import { categories } from '../app/questions.ts';

const measure = (value, font) => Array.from(value).length * font.size * 0.53;
const date = new Date('2026-12-17T23:30:00Z');
const report = {
  groupName: 'HMS 2A', completed: 8, total: 10, pie: true,
  categories: categories.map(category => ({
    title: category.title,
    questions: category.questions.map(question => question.options
      ? { ...question, kind: 'choice', historical: false, options: question.options.map((label, i) => ({label, count: i === 0 ? 5 : i === 1 ? 3 : 0})) }
      : { ...question, kind: 'text', historical: false, answers: ['Eine tolle Erfahrung!', 'Eine tolle Erfahrung!'], skipped: 6 }),
  })),
};
const visibleText = pages => pages.flat().filter(draw => draw.kind === 'text').map(draw => draw.text);

test('PDF report places the predefined choice charts in a compact two-column grid', () => {
  const pages = layoutReport(report, measure, date);
  const charts = pages.flat().filter(draw => draw.kind === 'chart');
  assert.equal(charts.length, 11);
  assert.equal(new Set(charts.map(chart => chart.x)).size, 2);
  assert.ok(pages.every(page => page.filter(draw => draw.kind === 'logo').length === 1));
  assert.ok(pages.every(page => page.some(draw => draw.kind === 'rect' && draw.h === 1 && draw.fill === '#062744')));
  assert.ok(pages.flat().some(draw => draw.kind === 'rect' && draw.h <= 1 && draw.w < PAGE_WIDTH / 2));
  assert.ok(visibleText(pages).includes('Anz.'));
  assert.ok(pages.length <= 4, '11 charts and 14 comments should fit in at most four pages');
  assert.equal(visibleText(pages).filter(text => text === 'Eine tolle Erfahrung!').length, 14);
  assert.ok(visibleText(pages).includes('8 von 10 Teilnehmenden haben geantwortet.'));
  const texts = visibleText(pages);
  const chapterTitles = categories.map(category => category.title);
  const headings = pages.flat().filter(draw => draw.kind === 'text' && draw.font.bold && draw.font.size === 14);
  assert.deepEqual(headings.map(draw => draw.text).filter(text => chapterTitles.includes(text)), chapterTitles);
  assert.ok(!texts.some(text => text.includes('(Fortsetzung)')));
  assert.ok(!texts.includes('Auswahlfragen'));
  assert.ok(!texts.includes('Freitextantworten'));
  const firstText = texts.findIndex(text => text.startsWith('Welche Fähigkeiten'));
  assert.ok(firstText > texts.indexOf('Praxisbezug und Lernerfahrung'));
  assert.ok(firstText < texts.indexOf('Zusammenarbeit und Betreuung'));
  assert.ok(charts.every(chart => chart.pie));
  assert.ok(layoutReport({...report, pie: false}, measure).flat().filter(draw => draw.kind === 'chart').every(chart => !chart.pie));
});

test('chapter grouping preserves interleaved choice and free-text questions in catalogue order', () => {
  const choice = label => ({kind: 'choice', id: label, label, historical: false,
    options: [{label: 'Ja', count: 3}, {label: 'Nein', count: 5}]});
  const freeText = (label, answer) => ({kind: 'text', id: label, label, historical: false, answers: [answer], skipped: 0});
  const pages = layoutReport({...report, categories: [
    {title: 'Kapitel A', questions: [choice('Frage A1'), freeText('Frage A2', 'Antwort A2'), choice('Frage A3')]},
    {title: 'Leeres Kapitel', questions: []},
    {title: 'Kapitel B', questions: [freeText('Frage B1', 'Antwort B1'), choice('Frage B2'), choice('Frage B3')]},
  ]}, measure);
  const texts = visibleText(pages);
  const expected = ['Kapitel A', 'Frage A1', 'Frage A2', 'Antwort A2', 'Frage A3',
    'Kapitel B', 'Frage B1', 'Antwort B1', 'Frage B2', 'Frage B3'];
  const mainTexts = pages.flat().filter(draw => draw.kind === 'text' && draw.font.size !== 9.5).map(draw => draw.text);
  assert.deepEqual(mainTexts.filter(text => expected.includes(text)), expected);
  assert.ok(!texts.includes('Leeres Kapitel'));
  assert.equal(pages.flat().filter(draw => draw.kind === 'chart').length, 4);
  const questionTitles = pages.flat().filter(draw => draw.kind === 'text' && /^Frage [AB]\d$/.test(draw.text));
  assert.ok(questionTitles.every(draw => draw.font.bold && draw.font.size === 11));
});

test('chart grid uses a consistent gutter, legend columns and shared metadata baseline', () => {
  const question = (label, count) => ({kind: 'choice', id: label, label, historical: false,
    options: [{label: 'Ja', count}, {label: 'Nein', count: 2}]});
  const pages = layoutReport({...report, categories: [{title: 'Kapitel', questions: [
    question('Kurze Frage', 1), question('Eine deutlich ausführlichere Frage mit einem längeren Titel', 1234),
    question('Frage drei', 12), question('Frage vier', 3),
  ]}]}, measure, date);
  assert.equal(pages.length, 1);
  const page = pages[0];
  const charts = page.filter(draw => draw.kind === 'chart');
  const meta = page.filter(draw => draw.kind === 'text' && /^\d+ Antworten$/.test(draw.text));
  const numericHeaders = page.filter(draw => draw.kind === 'text' && draw.text === 'Anz.');
  const percentHeaders = page.filter(draw => draw.kind === 'text' && draw.text === '%');
  const cardWidth = (PAGE_WIDTH - 2 * 40 - 32) / 2;
  assert.equal(charts[1].x - charts[0].x, cardWidth + 32);
  assert.ok(charts.every(chart => chart.w === 64 && chart.h === 64));
  assert.equal(charts[0].y, charts[1].y);
  assert.equal(meta[0].y, meta[1].y);
  assert.equal(meta[2].y, meta[3].y);
  assert.equal(numericHeaders[0].x, numericHeaders[2].x);
  assert.equal(numericHeaders[1].x, numericHeaders[3].x);
  assert.ok(Math.abs(percentHeaders[1].x + measure('%', percentHeaders[1].font) - (PAGE_WIDTH - 40)) < 0.01);
  assert.ok(Math.abs(percentHeaders[0].x + measure('%', percentHeaders[0].font) - (40 + cardWidth)) < 0.01);
});

test('a chapter spanning several pages does not duplicate its title in the running header', () => {
  const title = 'Persönliches Fazit';
  const pages = layoutReport({...report, categories: [{title, questions: [{
    kind: 'text', id: 'fazit', historical: false, label: 'Was hat dir gefallen?',
    skipped: 0, answers: Array.from({length: 100}, (_, i) => `Antwort ${i}`),
  }]}]}, measure, date);
  assert.ok(pages.length > 1);
  assert.ok(visibleText([pages[0]]).includes(report.groupName));
  assert.ok(!visibleText(pages).some(value => value.startsWith('Gruppe: ')));
  assert.ok(visibleText([pages[0]]).some(value => value.startsWith('Stand: ')));
  assert.ok(!visibleText(pages.slice(1)).some(value => value === report.groupName || value.startsWith('Stand: ')));
  assert.equal(pages[0].filter(draw => draw.kind === 'text' && draw.text === title && draw.font.bold).length, 1);
  for (const page of pages.slice(1)) {
    const chapter = page.find(draw => draw.kind === 'text' && draw.text === title);
    assert.equal(chapter, undefined);
    const firstQuestion = page.find(draw => draw.kind === 'text' && draw.text === 'Was hat dir gefallen?');
    assert.ok(firstQuestion);
    assert.equal(page.filter(draw => draw.kind === 'rect' && draw.h <= 1).length, 2, 'only header and footer rules on continuation pages');
  }
  assert.ok(!visibleText(pages).some(text => text.includes('(Fortsetzung)')));
});

test('full-width rules separate chapters but not questions within the same chapter', () => {
  const freeText = label => ({kind: 'text', id: label, label, historical: false, answers: [`Antwort ${label}`], skipped: 0});
  const pages = layoutReport({...report, categories: [
    {title: 'Kapitel A', questions: [freeText('A1'), freeText('A2')]},
    {title: 'Kapitel B', questions: [freeText('B1'), freeText('B2')]},
  ]}, measure, date);
  assert.equal(pages.length, 1);
  const page = pages[0];
  const rules = page.filter(draw => draw.kind === 'rect' && draw.h <= 1);
  const position = value => page.find(draw => draw.kind === 'text' && draw.text === value).y;
  assert.equal(rules.length, 4, 'header, summary, chapter separator and footer');
  assert.ok(rules.some(rule => rule.y > position('Antwort A2') && rule.y < position('Kapitel B')));
  assert.ok(!rules.some(rule => rule.y > position('A1') && rule.y < position('A2')));
  assert.ok(!rules.some(rule => rule.y > position('B1') && rule.y < position('B2')));
});

test('long and duplicate comments, historical wording and custom answer options survive pagination', () => {
  const answers = Array.from({length: 100}, (_, i) => `Kommentar ${i}: Grüße, 日本語 ✨`);
  answers.push('Wiederholt', 'Wiederholt', 'x'.repeat(250), ...['Zeile eins\nZeile zwei']);
  const options = Array.from({length: 100}, (_, i) => ({label: `Option ${i}`, count: i === 0 ? 1 : 0}));
  const pages = layoutReport({...report, categories: [{ title: 'Test', questions: [
    {kind: 'choice', id: 'c', historical: true, label: 'Frühere Frage', options},
    {kind: 'text', id: 't', historical: false, label: 'Freitext', answers, skipped: 3},
  ]}]}, measure);
  const texts = visibleText(pages);
  for (const answer of answers.slice(0, 100)) assert.ok(texts.includes(answer), answer);
  assert.equal(texts.filter(text => text === 'Wiederholt').length, 2);
  assert.ok(texts.includes('Zeile eins') && texts.includes('Zeile zwei'));
  assert.equal(texts.filter(text => /^x+$/.test(text)).join('').length, 250);
  for (const option of options) assert.ok(texts.includes(option.label));
  assert.ok(texts.some(text => text.includes('Frühere Fragefassung')));
  for (const draw of pages.flat()) {
    assert.ok(draw.x >= 0 && draw.y >= 0);
    assert.ok(draw.x + (draw.kind === 'text' ? measure(draw.text, draw.font) : draw.w) <= PAGE_WIDTH + 0.1, JSON.stringify(draw));
    assert.ok(draw.y + (draw.kind === 'text' ? draw.font.size * 1.35 : draw.h) <= PAGE_HEIGHT, JSON.stringify(draw));
  }
  assert.equal(pages.length, texts.filter(text => /^Seite \d+ von \d+$/.test(text)).length);
});

test('empty group gets a valid report and no unrequested overall evaluation', () => {
  const pages = layoutReport({...report, groupName: 'Leere Gruppe', categories: [], completed: 0, total: 0}, measure);
  assert.equal(pages.length, 1);
  assert.ok(visibleText(pages).includes('Noch keine Antworten vorhanden.'));
  assert.ok(visibleText(pages).includes('Leere Gruppe'));
});

test('very long question headings and group names do not block the chart grid', () => {
  const longHeading = 'Fragetext '.repeat(300).trim();
  const question = label => ({kind: 'choice', id: label, label, historical: false,
    options: [{label: 'Ja', count: 3}, {label: 'Nein', count: 5}]});
  const pages = layoutReport({...report, groupName: 'Sehr lange Gruppenbezeichnung '.repeat(3),
    categories: [{title: 'Kategorie', questions: [question(longHeading), question('Kurze Frage')]}]}, measure);
  assert.equal(pages.flat().filter(draw => draw.kind === 'chart').length, 2);
  assert.ok(pages.length < 10);
  assert.ok(pages.every(page => page.filter(draw => draw.kind === 'logo').length === 1));
});

test('filenames include the selected group and Swiss-local date, with unsafe characters removed', () => {
  assert.equal(reportFilename('HMS 2A', date), 'Umfrageauswertung_HMS 2A_18_12_2026.pdf');
  assert.equal(reportFilename('Klasse/A: 2?', date), 'Umfrageauswertung_Klasse-A- 2-_18_12_2026.pdf');
  assert.equal(reportFilename('HMS 2A', new Date('2026-02-03T12:00:00Z')), 'Umfrageauswertung_HMS 2A_03_02_2026.pdf');
  assert.deepEqual(wrapText('abc\n\ndef', 100, {size: 10}, measure), ['abc', '', 'def']);
});

test('the binary PDF contains page and image objects and exact cross-reference offsets', () => {
  const bytes = Uint8Array.from([255, 216, 255, 217]);
  const pdf = createImagePdf([{bytes, width: 100, height: 200}, {bytes, width: 100, height: 200}]);
  // Latin-1 preserves binary byte offsets; the fixture tests the container, not JPEG decoding.
  const content = Buffer.from(pdf).toString('latin1');
  assert.ok(content.startsWith('%PDF-1.4'));
  assert.match(content, /\/Count 2\b/);
  assert.equal((content.match(/\/Subtype \/Image/g) || []).length, 2);
  const offset = Number(content.match(/startxref\n(\d+)/)[1]);
  assert.equal(content.slice(offset, offset + 4), 'xref');
  const entries = content.slice(offset).split('\n').slice(3, 11);
  entries.forEach((entry, index) => {
    const pos = Number(entry.slice(0, 10));
    assert.ok(content.slice(pos).startsWith(`${index + 1} 0 obj\n`));
  });
});
