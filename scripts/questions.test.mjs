import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categories, readAnswers, readQuestionDefinition, textLimit } from '../app/questions.ts';

const catalog = [{title: 'Test', questions: [
  {id: 'choice', label: 'Auswahl', options: ['Ja', 'Nein']},
  {id: 'required', label: 'Pflichttext'},
  {id: 'optional', label: 'Optionaler Text', optional: true},
]}];

function form(values) {
  const result = new FormData();
  for (const [key, value] of Object.entries(values)) result.set(key, value);
  return result;
}

const valid = {choice: 'Ja', required: 'Antwort'};

test('optional text may be omitted, empty or whitespace-only', () => {
  for (const answer of [undefined, '', '  \n  ']) {
    const values = answer === undefined ? valid : {...valid, optional: answer};
    assert.deepEqual(readAnswers(form(values), catalog), {...valid, optional: ''});
  }
});

test('optional text is saved and trimmed if provided', () => {
  assert.deepEqual(readAnswers(form({...valid, optional: '  Feedback  '}), catalog), {...valid, optional: 'Feedback'});
});

test('mandatory and legacy free-text questions still reject empty answers', () => {
  for (const required of ['', '   ']) {
    assert.equal(readAnswers(form({...valid, required}), catalog), null);
  }
  assert.equal(readAnswers(form({choice: 'Ja'}), catalog), null);
  const legacy = form(Object.fromEntries(categories.flatMap(c => c.questions.map(q => [q.id, q.options?.[0] ?? 'Antwort']))));
  assert.ok(readAnswers(legacy, categories));
  legacy.delete('pw7');
  assert.equal(readAnswers(legacy, categories), null);
});

test('choice questions remain mandatory and accept only configured options', () => {
  assert.equal(readAnswers(form({required: 'Antwort'}), catalog), null);
  assert.equal(readAnswers(form({...valid, choice: 'Ungültig'}), catalog), null);
  const withOptionalChoice = [{title: 'Test', questions: [{...catalog[0].questions[0], optional: true}]}];
  assert.equal(readAnswers(new FormData(), withOptionalChoice), null);
});

test('both text types enforce the length limit and reject uploaded files', () => {
  for (const field of ['required', 'optional']) {
    assert.equal(readAnswers(form({...valid, [field]: 'x'.repeat(textLimit + 1)}), catalog), null);
    assert.ok(readAnswers(form({...valid, [field]: 'x'.repeat(textLimit)}), catalog));
    const invalid = form(valid);
    invalid.set(field, new Blob(['text']), 'file.txt');
    assert.equal(readAnswers(invalid, catalog), null);
  }
});

function questionForm(label, options) {
  const result = form({label, type: 'choice'});
  for (const option of options) result.append('option', option);
  return result;
}

test('every predefined choice question supports custom answer wording and order', () => {
  const predefined = categories.flatMap(category => category.questions).filter(question => question.options);
  assert.ok(predefined.length > 0);
  for (const existing of predefined) {
    const oldOptions = [...existing.options];
    const customOptions = ['Vollständig zufrieden', 'Teilweise – mit Verbesserungspotenzial', 'Keine Beurteilung möglich'];
    const edited = readQuestionDefinition(questionForm(existing.label, customOptions), 'edited-' + existing.id);
    assert.deepEqual(edited.options, customOptions);
    const editedCatalog = [{title: 'Neu', questions: [edited]}];
    assert.deepEqual(readAnswers(form({[edited.id]: customOptions[1]}), editedCatalog), {[edited.id]: customOptions[1]});
    assert.equal(readAnswers(form({[edited.id]: existing.options[0]}), editedCatalog), null);
    // Existing invitations continue to use unmodified original options.
    assert.deepEqual(existing.options, oldOptions);
    assert.deepEqual(readAnswers(form({[existing.id]: oldOptions[0]}), [{title: 'Alt', questions: [existing]}]), {[existing.id]: oldOptions[0]});
  }
});

test('answer labels can be added or removed; at least two unique nonempty labels are required', () => {
  assert.deepEqual(readQuestionDefinition(questionForm('Frage', [' Ja ', 'Nein']), 'q').options, ['Ja', 'Nein']);
  assert.deepEqual(readQuestionDefinition(questionForm('Frage', ['A', 'B', 'C', 'D', 'E', 'F']), 'q').options, ['A', 'B', 'C', 'D', 'E', 'F']);
  for (const options of [[], ['A'], ['A', ' '], [' A ', 'A']]) {
    assert.equal(readQuestionDefinition(questionForm('Frage', options), 'q'), null);
  }
  const invalid = questionForm('Frage', ['A', 'B']);
  invalid.append('option', new Blob(['text']), 'file.txt');
  assert.equal(readQuestionDefinition(invalid, 'q'), null);
});

test('editing question definitions keeps optional exclusively available for free text', () => {
  const optionalForm = form({label: 'Frage', type: 'text', optional: 'on'});
  assert.deepEqual(readQuestionDefinition(optionalForm, 'q'), {id: 'q', label: 'Frage', optional: true});
  optionalForm.delete('optional');
  assert.deepEqual(readQuestionDefinition(optionalForm, 'q'), {id: 'q', label: 'Frage'});
  const choiceForm = questionForm('Frage', ['A', 'B']);
  choiceForm.set('optional', 'on');
  assert.deepEqual(readQuestionDefinition(choiceForm, 'q'), {id: 'q', label: 'Frage', options: ['A', 'B']});
});
