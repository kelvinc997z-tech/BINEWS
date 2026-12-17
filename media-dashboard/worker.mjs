import {DurableObject} from 'cloudflare:workers';
import {createWorker} from './application.mjs';

export class DraftVault extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS drafts (id TEXT PRIMARY KEY, data BLOB NOT NULL)");
  }
  list() {
    return this.sql.exec("SELECT id FROM drafts ORDER BY id").toArray().map(row => row.id);
  }
  read(id) {
    return this.sql.exec("SELECT data FROM drafts WHERE id = ?", id).toArray()[0]?.data ?? null;
  }
  save(id, data) {
    this.sql.exec("INSERT INTO drafts (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data", id, data);
  }
}

const worker = createWorker(env => env.DRAFT_VAULT.getByName('private-reels-v1'));
export default worker;
