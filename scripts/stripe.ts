import { database } from '../src/server/database';
import { Workspace } from '../src/server/workspace';
import { setupStripe } from '../src/server/billing';

setupStripe(new Workspace(database())).then(console.log).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
