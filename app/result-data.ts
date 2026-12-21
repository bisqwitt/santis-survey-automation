import type { Catalog } from './catalog';

export type Answers = Record<string, string | number>;
export type SurveyResponse = { catalog: number; answers: Answers };

type ResultBase = { id: string; label: string; historical: boolean };
export type Distribution = ResultBase & {
  kind: 'choice';
  options: { label: string; count: number }[];
};
export type TextResult = ResultBase & {
  kind: 'text';
  answers: string[];
  skipped: number;
};
export type QuestionResult = Distribution | TextResult;
export type ResultCategory = { title: string; questions: QuestionResult[] };

export function aggregateResults(
  catalogs: ReadonlyMap<number, Catalog>,
  responses: readonly SurveyResponse[],
  latest: number,
): ResultCategory[] {
  const seen = new Set<string>();
  const grouped = new Map<string, QuestionResult[]>();
  const questionIds = new Map([...catalogs].map(([id, catalog]) => [
    id, new Set(catalog.flatMap(c => c.questions.map(q => q.id))),
  ]));

  // Show unchanged questions only once, in their latest category. Edited questions
  // keep their own results under the historical question version.
  for (const [version, catalog] of [...catalogs].sort(([a], [b]) => b - a)) {
    for (const category of catalog) {
      for (const question of category.questions) {
        if (seen.has(question.id)) continue;
        seen.add(question.id);

        const eligible = responses.filter(response => questionIds.get(response.catalog)?.has(question.id));
        if (!eligible.length) continue;
        const values = eligible.map(response => response.answers[question.id])
          .filter(value => value != null).map(String);
        const base = { id: question.id, label: question.label, historical: version !== latest };
        let result: QuestionResult;

        if (question.options) {
          if (!values.length) continue;
          result = {...base, kind: 'choice', options: question.options.map(label => ({
            label, count: values.filter(value => value === label).length,
          }))};
        } else {
          // Preserve duplicate responses and line breaks; an empty optional answer is not a comment.
          const answers = values.filter(value => value.trim() !== '');
          result = {...base, kind: 'text', answers, skipped: eligible.length - answers.length};
        }

        const questions = grouped.get(category.title) ?? [];
        questions.push(result);
        grouped.set(category.title, questions);
      }
    }
  }
  return [...grouped].map(([title, questions]) => ({title, questions}));
}
