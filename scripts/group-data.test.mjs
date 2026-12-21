import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { deleteGroupRecord, listEvaluationGroups, listGroupParticipants, listGroups, migrateParticipantGroups, readGroupId, resolveEvaluationGroup, saveGroupRecord, saveParticipantRecord } from '../app/group-data.js';
import { aggregateResults } from '../app/result-data.ts';

function database(t) {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE catalogs (id INTEGER PRIMARY KEY, body TEXT NOT NULL);
    INSERT INTO catalogs VALUES(1,'[]'),(2,'[]');
    CREATE TABLE participants (token TEXT PRIMARY KEY, first TEXT NOT NULL, last TEXT NOT NULL,
      email TEXT NOT NULL, answers TEXT, catalog INTEGER NOT NULL DEFAULT 1);
    INSERT INTO participants VALUES('old-token','Test','Person','test@example.test','{"pw1":"Gut"}',1);
    INSERT INTO participants VALUES('open-token','Open','Person','open@example.test',NULL,1);`);
  return db;
}

test('existing database migration is idempotent and preserves participants, tokens, answers and catalogs', t=>{
  const db=database(t);
  const before=db.prepare('SELECT * FROM participants ORDER BY token').all().map(row=>({...row}));
  const catalogs=db.prepare('SELECT * FROM catalogs ORDER BY id').all();
  db.exec('BEGIN IMMEDIATE');
  migrateParticipantGroups(db);
  migrateParticipantGroups(db);
  db.exec('COMMIT');
  assert.deepEqual(db.prepare('SELECT * FROM participants ORDER BY token').all().map(row=>({...row})),before.map(row=>({...row,group_id:null})));
  assert.deepEqual(db.prepare('SELECT * FROM catalogs ORDER BY id').all(),catalogs);
  assert.deepEqual(listGroups(db),[]);
});

test('groups can be created and renamed, with unique nonempty names', t=>{
  const db=database(t);
  migrateParticipantGroups(db);
  assert.equal(saveGroupRecord(db,null,'  Gruppe A  '),'ok');
  const group=listGroups(db)[0];
  assert.equal(Object.getPrototypeOf(group),Object.prototype);
  assert.equal(group.name,'Gruppe A');
  assert.equal(group.memberCount,0);
  assert.equal(saveGroupRecord(db,null,'gruppe a'),'duplicate');
  assert.equal(saveGroupRecord(db,null,' '),'invalid');
  assert.equal(saveGroupRecord(db,null,'x'.repeat(101)),'invalid');
  assert.equal(saveGroupRecord(db,null,'Gruppe B'),'ok');
  assert.equal(saveGroupRecord(db,group.id,'Gruppe B'),'duplicate');
  assert.equal(saveGroupRecord(db,group.id,'Neue Gruppe'),'ok');
  assert.equal(listGroups(db).find(g=>g.id===group.id).name,'Neue Gruppe');
  assert.equal(saveGroupRecord(db,999,'Unbekannt'),'missing');
});

test('participant assignment, editing and group deletion preserve invitations and completed answers', t=>{
  const db=database(t);
  migrateParticipantGroups(db);
  saveGroupRecord(db,null,'Gruppe A');
  saveGroupRecord(db,null,'Gruppe B');
  const [a,b]=listGroups(db);
  const fields={first:'Test',last:'Person',email:'test@example.test',groupId:a.id};
  assert.ok(saveParticipantRecord(db,'old-token',fields,'unused-token'));
  assert.ok(saveParticipantRecord(db,null,{...fields,first:'Neu'},'new-token'));
  assert.ok(saveParticipantRecord(db,'open-token',{...fields,groupId:b.id},'unused-token'));
  assert.deepEqual(listGroups(db).map(g=>g.memberCount),[2,1]);
  const newPerson=db.prepare('SELECT catalog,answers,group_id FROM participants WHERE token=?').get('new-token');
  assert.deepEqual({...newPerson},{catalog:2,answers:null,group_id:a.id});
  const before=db.prepare('SELECT token,first,last,email,answers,catalog FROM participants ORDER BY token').all();
  assert.ok(deleteGroupRecord(db,a.id));
  assert.deepEqual(db.prepare('SELECT token,first,last,email,answers,catalog FROM participants ORDER BY token').all(),before);
  assert.equal(db.prepare('SELECT group_id FROM participants WHERE token=?').get('old-token').group_id,null);
  assert.equal(db.prepare('SELECT group_id FROM participants WHERE token=?').get('new-token').group_id,null);
  assert.equal(db.prepare('SELECT group_id FROM participants WHERE token=?').get('open-token').group_id,b.id);
  assert.deepEqual(listGroups(db).map(g=>g.memberCount),[1]);
  assert.equal(deleteGroupRecord(db,a.id),false);
  saveGroupRecord(db,null,'Neue Gruppe');
  assert.notEqual(listGroups(db).find(g=>g.name==='Neue Gruppe').id,a.id);
});

test('invalid or deleted groups cannot be assigned; unassigned participants remain allowed', t=>{
  const db=database(t);
  migrateParticipantGroups(db);
  const fields={first:'Test',last:'Person',email:'test@example.test',groupId:999};
  assert.equal(saveParticipantRecord(db,null,fields,'invalid-token'),false);
  assert.equal(saveParticipantRecord(db,'old-token',fields,'unused-token'),false);
  assert.equal(db.prepare('SELECT count(*) AS n FROM participants').get().n,2);
  assert.ok(saveParticipantRecord(db,null,{...fields,groupId:null},'new-token'));
  assert.equal(db.prepare('SELECT group_id FROM participants WHERE token=?').get('new-token').group_id,null);
  assert.throws(()=>db.prepare('UPDATE participants SET group_id=999 WHERE token=?').run('new-token'),/FOREIGN KEY/);
  assert.equal(readGroupId('42'),42);
  assert.equal(readGroupId(''),null);
  assert.equal(readGroupId(null),null);
  for (const id of ['0','-1','1.5','1 OR 1=1','99999999999999999999',new Blob(['1'])]) assert.equal(readGroupId(id),undefined);
});

test('evaluation offers only actual groups and an optional unassigned group, never an overall group', t=>{
  const db=database(t);
  migrateParticipantGroups(db);
  saveGroupRecord(db,null,'Gruppe A');
  saveGroupRecord(db,null,'Gruppe B');
  const [a,b]=listGroups(db);
  db.prepare('UPDATE participants SET group_id=? WHERE token=?').run(b.id,'open-token');
  const groups=listEvaluationGroups(db);
  assert.deepEqual(groups.map(g=>[g.key,g.memberCount]),[[String(a.id),0],[String(b.id),1],['ohne',1]]);
  assert.equal(resolveEvaluationGroup(groups,undefined).id,b.id);
  assert.equal(resolveEvaluationGroup(groups,String(a.id)).id,a.id);
  assert.equal(resolveEvaluationGroup(groups,'ohne').id,null);
  assert.equal(resolveEvaluationGroup(groups,'alle'),undefined);
  assert.equal(resolveEvaluationGroup(groups,'999'),undefined);
  assert.deepEqual(listGroupParticipants(db,a.id),[]);
  assert.throws(()=>listGroupParticipants(db,undefined),/Ungültige Gruppe/);
});

test('evaluation isolates choice counts, free-text answers and individual participants by group', t=>{
  const db=database(t);
  migrateParticipantGroups(db);
  saveGroupRecord(db,null,'Gruppe A');
  saveGroupRecord(db,null,'Gruppe B');
  const [a,b]=listGroups(db);
  const catalog=[{title:'Feedback',questions:[{id:'pw1',label:'Bewertung',options:['Gut','Schlecht']},{id:'text',label:'Kommentar'}]}];
  const catalogs=new Map([[1,catalog]]);
  db.prepare('UPDATE participants SET group_id=?, answers=? WHERE token=?').run(a.id,JSON.stringify({pw1:'Gut',text:'Nur Gruppe A'}),'old-token');
  db.prepare('UPDATE participants SET group_id=? WHERE token=?').run(a.id,'open-token');
  const insert=db.prepare('INSERT INTO participants(token,first,last,email,answers,catalog,group_id) VALUES (?,?,?,?,?,1,?)');
  insert.run('group-b-token','B','Person','b@example.test',JSON.stringify({pw1:'Schlecht',text:'Nur Gruppe B'}),b.id);
  insert.run('unassigned-token','C','Person','c@example.test',JSON.stringify({pw1:'Gut',text:'Ohne Gruppe'}),null);

  function evaluate(id) {
    const people=listGroupParticipants(db,id);
    const completed=people.filter(p=>p.answers!==null);
    const results=aggregateResults(catalogs,completed.map(p=>({catalog:p.catalog,answers:JSON.parse(p.answers)})),1);
    return {people,completed,questions:results[0]?.questions ?? []};
  }
  const groupA=evaluate(a.id);
  assert.equal(groupA.people.length,2);
  assert.deepEqual(groupA.completed.map(p=>p.token),['old-token']);
  assert.deepEqual(groupA.questions[0].options,[{label:'Gut',count:1},{label:'Schlecht',count:0}]);
  assert.deepEqual(groupA.questions[1].answers,['Nur Gruppe A']);
  const groupB=evaluate(b.id);
  assert.deepEqual(groupB.completed.map(p=>p.token),['group-b-token']);
  assert.deepEqual(groupB.questions[0].options,[{label:'Gut',count:0},{label:'Schlecht',count:1}]);
  assert.deepEqual(groupB.questions[1].answers,['Nur Gruppe B']);
  assert.deepEqual(evaluate(null).questions[1].answers,['Ohne Gruppe']);
  assert.ok(deleteGroupRecord(db,a.id));
  const unassigned=evaluate(null);
  assert.equal(unassigned.people.length,3);
  assert.deepEqual(unassigned.questions[1].answers,['Ohne Gruppe','Nur Gruppe A']);
  assert.deepEqual(evaluate(b.id).questions[1].answers,['Nur Gruppe B']);
});
