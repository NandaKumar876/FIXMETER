import { readFileSync } from 'node:fs';
import { database } from '../src/server/database';
import { Workspace } from '../src/server/workspace';

const db = database();
const workspace = new Workspace(db);
if (process.argv.includes('seed') && !workspace.catalogues().some((catalogue) => catalogue.is_demo)) {
  workspace.upload('Field Supply sample catalogue', readFileSync('public/sample-catalogue.csv', 'utf8'), {}, true);
}
console.log('FixMeter database ready.');
db.close();
