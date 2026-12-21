/** @typedef {{id: number, name: string, memberCount: number}} ParticipantGroup */

// Run inside the existing database-initialization transaction. NULL is the
// default for existing participants; deleting a group never deletes a member.
export function migrateParticipantGroups(database) {
  database.exec(`CREATE TABLE IF NOT EXISTS participant_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(trim(name)) BETWEEN 1 AND 100)
  )`);
  if (!database.prepare('PRAGMA table_info(participants)').all().some(column => column.name === 'group_id')) {
    database.exec('ALTER TABLE participants ADD COLUMN group_id INTEGER REFERENCES participant_groups(id) ON DELETE SET NULL');
  }
  database.exec('CREATE INDEX IF NOT EXISTS participants_group_idx ON participants(group_id)');
}

/** @returns {ParticipantGroup[]} */
export function listGroups(database) {
  return database.prepare(`SELECT g.id, g.name, count(p.token) AS memberCount
    FROM participant_groups g LEFT JOIN participants p ON p.group_id=g.id
    GROUP BY g.id, g.name ORDER BY g.name COLLATE NOCASE, g.id`).all()
    .map(row => ({id:Number(row.id),name:String(row.name),memberCount:Number(row.memberCount)}));
}

/** @typedef {{key:string,id:number|null,name:string,memberCount:number}} EvaluationGroup */

/** @returns {EvaluationGroup[]} */
export function listEvaluationGroups(database) {
  const groups=listGroups(database).map(group=>({...group,key:String(group.id)}));
  const unassigned=Number(database.prepare('SELECT count(*) AS count FROM participants WHERE group_id IS NULL').get()?.count ?? 0);
  return unassigned>0 ? [...groups,{key:'ohne',id:null,name:'Ohne Gruppe',memberCount:unassigned}] : groups;
}

/** @returns {EvaluationGroup | undefined} */
export function resolveEvaluationGroup(groups, requested) {
  if (requested!==undefined) return groups.find(group=>group.key===requested);
  return groups.find(group=>group.memberCount>0) ?? groups[0];
}

/** @returns {{token:string,first:string,last:string,email:string,answers:string|null,catalog:number}[]} */
export function listGroupParticipants(database, groupId) {
  if (groupId!==null && !validGroupId(groupId)) throw new Error('Ungültige Gruppe.');
  // IS treats NULL as the unassigned group, not as a wildcard for all participants.
  return database.prepare(`SELECT token,first,last,email,answers,catalog FROM participants
    WHERE group_id IS ? ORDER BY rowid DESC`).all(groupId)
    .map(row=>({token:String(row.token),first:String(row.first),last:String(row.last),email:String(row.email),
      answers:row.answers===null ? null : String(row.answers),catalog:Number(row.catalog)}));
}

function validGroupId(id) { return Number.isSafeInteger(id) && id > 0; }

/** @returns {number | null | undefined} Null means no group; undefined means invalid input. */
export function readGroupId(value) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return undefined;
  const id = Number(value);
  return validGroupId(id) ? id : undefined;
}

/** @returns {'ok' | 'invalid' | 'duplicate' | 'missing'} */
export function saveGroupRecord(database, id, rawName) {
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  if (!name || name.length > 100 || (id !== null && !validGroupId(id))) return 'invalid';
  if (id === null) {
    const result = database.prepare('INSERT INTO participant_groups(name) VALUES (?) ON CONFLICT(name) DO NOTHING').run(name);
    return result.changes ? 'ok' : 'duplicate';
  }
  const result = database.prepare(`UPDATE participant_groups SET name=? WHERE id=?
    AND NOT EXISTS (SELECT 1 FROM participant_groups WHERE name=? COLLATE NOCASE AND id<>?)`).run(name,id,name,id);
  if (result.changes) return 'ok';
  return database.prepare('SELECT 1 FROM participant_groups WHERE id=?').get(id) ? 'duplicate' : 'missing';
}

export function deleteGroupRecord(database, id) {
  if (!validGroupId(id)) return false;
  return !!database.prepare('DELETE FROM participant_groups WHERE id=?').run(id).changes;
}

// The group existence check and mutation are one SQL statement. A group deleted
// since the form was opened cannot result in a dangling participant assignment.
export function saveParticipantRecord(database, token, {first, last, email, groupId}, newToken) {
  if (groupId !== null && !validGroupId(groupId)) return false;
  if (token) {
    return !!database.prepare(`UPDATE participants SET first=?, last=?, email=?, group_id=? WHERE token=?
      AND (? IS NULL OR EXISTS (SELECT 1 FROM participant_groups WHERE id=?))`)
      .run(first,last,email,groupId,token,groupId,groupId).changes;
  }
  return !!database.prepare(`INSERT INTO participants(token,first,last,email,catalog,group_id)
    SELECT ?,?,?,?,(SELECT max(id) FROM catalogs),?
    WHERE ? IS NULL OR EXISTS (SELECT 1 FROM participant_groups WHERE id=?)`)
    .run(newToken,first,last,email,groupId,groupId,groupId).changes;
}
