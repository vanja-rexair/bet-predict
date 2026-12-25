import { openDb } from './db.ts';
import { ingestAll, ingestPbp, backfillOdds } from './pipeline/ingest.ts';

const db = openDb();
switch (process.argv[2]) {
  case 'ingest':
    await ingestAll(db);
    break;
  case 'pbp':
    await ingestPbp(db);
    break;
  case 'odds':
    await backfillOdds(db);
    break;
  case 'train': {
    const { train } = await import('./pipeline/train.ts');
    train(db);
    break;
  }
  case 'update': {
    const { update } = await import('./pipeline/update.ts');
    await update(db);
    break;
  }
  case 'all': {
    // NBA i fudbal: greška u jednom ne zaustavlja drugi.
    const { update } = await import('./pipeline/update.ts');
    const { footballUpdate } = await import('./football/update.ts');
    for (const job of [() => update(db), () => footballUpdate()]) {
      try { await job(); } catch (e) { console.error(e); process.exitCode = 1; }
    }
    break;
  }
  case 'football': {
    const { footballUpdate } = await import('./football/update.ts');
    await footballUpdate();
    break;
  }
  case 'football-ingest': {
    const { openFbDb } = await import('./football/store.ts');
    const { ingest } = await import('./football/ingest.ts');
    await ingest(openFbDb());
    break;
  }
  case 'football-tune': {
    const { openFbDb } = await import('./football/store.ts');
    const { tune } = await import('./football/tune.ts');
    tune(openFbDb());
    break;
  }
  default:
    console.error('Komande: ingest | pbp | odds | train | update | all | football | football-ingest | football-tune');
    process.exitCode = 1;
}
