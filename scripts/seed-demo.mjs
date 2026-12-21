import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readAnswers } from '../app/questions.ts';

// Explicitly run in a local, initialized development environment only.
const path = 'data/survey.sqlite';
const name = 'Demo - HMS Projektwochen';
const completed = 12;
const total = 15;
if (process.env.NODE_ENV === 'production') throw new Error('Demodaten nur lokal erzeugen.');
if (!existsSync(path)) throw new Error('Zuerst die lokale Anwendung starten und die Datenbank einrichten.');

const comments = {
  pw7: [
    'Ich habe gelernt, Aufgaben selbstständig zu planen und die Ergebnisse verständlich zu präsentieren.',
    'Die Zusammenarbeit im Team und das gezielte Nachfragen haben mir geholfen.',
    'Ich kann jetzt besser mit Excel umgehen und Informationen strukturieren.',
    'Ich habe mehr Sicherheit beim Umgang mit neuen Programmen gewonnen.',
    'Besonders hilfreich war das Feedback zu meiner Arbeitsweise.',
    'Ich habe gelernt, bei einem Problem zuerst selbst nach einer Lösung zu suchen.',
  ],
  pw13: [
    'Die praktischen Aufgaben haben mir am besten gefallen, weil wir direkt etwas ausprobieren konnten.',
    'Die Gruppenarbeit war abwechslungsreich und alle konnten etwas beitragen.',
    'Die Präsentation am Schluss war spannend, weil wir die Ergebnisse der anderen gesehen haben.',
    'Mir hat gefallen, verschiedene Abteilungen kennenzulernen.',
    'Am liebsten habe ich an den Aufgaben am Computer gearbeitet.',
    'Die gemeinsamen Übungen mit den anschliessenden Besprechungen.',
  ],
  pw14: [
    'Bei einigen Aufgaben hätte ich gerne mehr Zeit gehabt.',
    'Eine kurze Einführung in die verwendeten Programme wäre hilfreich gewesen.',
    'Mir hat nichts gefehlt.',
    'Ich hätte mir etwas mehr Zeit für Fragen und Rückmeldungen gewünscht.',
    'Mehr praktische Beispiele zu Beginn der Woche wären gut gewesen.',
    'Die Aufgaben hätten teilweise etwas klarer beschrieben sein können.',
  ],
  pw15: [
    'Dass gute Kommunikation im Team genauso wichtig ist wie fachliches Wissen.',
    'Ich habe gemerkt, dass ich gerne selbstständig an Projekten arbeite.',
    'Auch wenn etwas nicht sofort klappt, kann man durch Ausprobieren viel lernen.',
    'Ich habe einen realistischeren Eindruck vom Berufsalltag bekommen.',
    'Eine gute Planung spart am Ende viel Zeit.',
    'Es lohnt sich, Fragen zu stellen und Feedback anzunehmen.',
  ],
  pw16: [
    'Wie verschieden die Aufgaben in den einzelnen Abteilungen sind.',
    'Die Geduld der Betreuungspersonen, wenn etwas nicht sofort funktioniert hat.',
    'Dass wir innerhalb kurzer Zeit so viel Neues ausprobieren konnten.',
    'Wie gut die Zusammenarbeit trotz unterschiedlicher Erfahrungen funktioniert hat.',
    'Ich war positiv überrascht, wie viel Verantwortung wir übernehmen durften.',
    'Die abwechslungsreiche Gestaltung der beiden Wochen.',
  ],
  pw17: [
    'Mehr Zeit für umfangreichere Aufgaben und eine kurze Zwischenbesprechung einplanen.',
    'Die Arbeitsaufträge zu Beginn der Woche gemeinsam durchgehen.',
    'Mehr praktische Aufgaben und etwas weniger Theorie.',
    'Ich würde die Gruppeneinteilung etwas abwechslungsreicher gestalten.',
    'Eine kurze Übersicht mit allen Terminen und Aufgaben wäre hilfreich.',
    'Die Projektwochen waren gut gestaltet. Ich würde wenig ändern.',
  ],
  other: [
    'Vielen Dank für die gute Betreuung während der Projektwochen.',
    'Ich habe mich wohlgefühlt und würde gerne wieder an einem solchen Projekt teilnehmen.',
    'Die beiden Wochen haben mir einen guten Überblick gegeben.',
    'Alles in allem eine wertvolle Erfahrung.',
    'Die Atmosphäre war angenehm und ich konnte jederzeit Fragen stellen.',
    'Ich würde die Projektwochen anderen Teilnehmenden weiterempfehlen.',
  ],
};

const db = new DatabaseSync(path);
try {
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; BEGIN IMMEDIATE');
  try {
    if (db.prepare('SELECT id FROM participant_groups WHERE name=?').get(name)) {
      db.exec('ROLLBACK');
      console.log('Demo-Gruppe besteht bereits; keine Daten geändert.');
    } else {
      const catalog = db.prepare('SELECT id, body FROM catalogs ORDER BY id DESC LIMIT 1').get();
      if (!catalog) throw new Error('Kein Fragekatalog vorhanden.');
      const categories = JSON.parse(catalog.body);
      const groupId = db.prepare('INSERT INTO participant_groups(name) VALUES (?)').run(name).lastInsertRowid;
      const insert = db.prepare('INSERT INTO participants(token,first,last,email,catalog,group_id,answers) VALUES (?,?,?,?,?,?,?)');
      for (let i = 0; i < total; i++) {
        const form = new FormData();
        if (i < completed) {
          let questionIndex = 0;
          for (const question of categories.flatMap(category => category.questions)) {
            const j = questionIndex++;
            if (question.options) {
              // Varied distributions, sometimes unanimous, with a mix of positive and critical responses.
              const position = (i * 7 + j * 3 + Math.floor(i * i / 3)) % 12;
              const chosen = j % 7 === 0 ? Math.min(1, question.options.length - 1)
                : Math.min(question.options.length - 1, position < 5 ? 0 : position < 9 ? 1 : position < 11 ? 2 : 3 + (i % 2));
              form.set(question.id, question.options[chosen]);
            } else if (!(question.optional && (i + j) % 3 === 0)) {
              const pool = comments[question.id] ?? comments.other;
              form.set(question.id, pool[(i + j) % pool.length]);
            }
          }
        }
        const answers = i < completed ? readAnswers(form, categories) : null;
        if (i < completed && !answers) throw new Error('Demoantworten entsprechen nicht dem aktuellen Fragekatalog.');
        const number = String(i + 1).padStart(2, '0');
        insert.run(randomUUID(), 'Beispiel', 'Person ' + number, 'demo.hms.' + number + '@example.invalid',
          catalog.id, groupId, answers === null ? null : JSON.stringify(answers));
      }
      db.exec('COMMIT');
      console.log(`Demo-Gruppe "${name}": ${completed} abgeschlossen, ${total - completed} offen.`);
    }
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
} finally {
  db.close();
}
