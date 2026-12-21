import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aggregateResults } from '../app/result-data.ts';

const text = {id: 'feedback', label: 'Was hat dir gefallen?', optional: true};
const choice = {id: 'rating', label: 'Bewertung', options: ['1', '2', '3']};
const catalog = [{title: 'Feedback', questions: [choice, text]}];

test('all free-text answers are collected, including duplicates and line breaks', () => {
  const groups = aggregateResults(new Map([[1, catalog]]), [
    {catalog: 1, answers: {rating: '2', feedback: 'Sehr gut\nVielen Dank!'}},
    {catalog: 1, answers: {rating: 2, feedback: 'Sehr gut\nVielen Dank!'}},
    {catalog: 1, answers: {rating: '1', feedback: 'Mehr Zeit'}},
    {catalog: 1, answers: {rating: '3', feedback: ''}},
    {catalog: 1, answers: {rating: '3', feedback: ' \n '}},
    {catalog: 1, answers: {rating: '3'}},
  ], 1);

  assert.deepEqual(groups[0].questions[1], {
    id: 'feedback', label: text.label, historical: false, kind: 'text',
    answers: ['Sehr gut\nVielen Dank!', 'Sehr gut\nVielen Dank!', 'Mehr Zeit'], skipped: 3,
  });
  assert.deepEqual(groups[0].questions[0], {
    id: 'rating', label: choice.label, historical: false, kind: 'choice',
    options: [{label: '1', count: 1}, {label: '2', count: 2}, {label: '3', count: 3}],
  });
});

test('shared questions combine versions and edited questions retain historical answers', () => {
  const oldText = {...text, id: 'old', label: 'Frühere Frage'};
  const newText = {...text, id: 'new', label: 'Neue Frage'};
  const oldCatalog = [{title: 'Alt', questions: [choice, text, oldText]}];
  const newCatalog = [{title: 'Aktuell', questions: [choice, text, newText]}];
  const groups = aggregateResults(new Map([[1, oldCatalog], [2, newCatalog]]), [
    {catalog: 1, answers: {rating: '1', feedback: 'Alt', old: 'Historisch'}},
    {catalog: 2, answers: {rating: '2', feedback: 'Neu', new: ''}},
  ], 2);
  const questions = groups.flatMap(g => g.questions);
  assert.equal(questions.length, 4);
  assert.deepEqual(questions.find(q => q.id === 'feedback').answers, ['Alt', 'Neu']);
  assert.deepEqual(questions.find(q => q.id === 'old').answers, ['Historisch']);
  assert.equal(questions.find(q => q.id === 'old').historical, true);
  assert.equal(questions.find(q => q.id === 'new').historical, false);
  assert.equal(questions.find(q => q.id === 'new').skipped, 1);
  assert.equal(questions.find(q => q.id === 'old').skipped, 0);
  assert.equal(groups[0].title, 'Aktuell');
});

test('a text-only category appears even when every assigned respondent skips it', () => {
  const catalogs = new Map([[1, [{title: 'Freitext', questions: [text]}]]]);
  assert.deepEqual(aggregateResults(catalogs, [], 1), []);
  const results = aggregateResults(catalogs, [{catalog: 1, answers: {feedback: ''}}], 1);
  assert.deepEqual(results[0].questions[0].answers, []);
  assert.equal(results[0].questions[0].skipped, 1);
});
