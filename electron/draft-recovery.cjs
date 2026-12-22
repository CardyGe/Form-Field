'use strict';
const fs = require('node:fs/promises');
const { atomicWrite, validateProject } = require('./export-manager.cjs');
// Separate from both autosaves: neither committed document is replaced by a private draft.
function draftRecovery(file) {
  let queue = Promise.resolve(), blocked = false;
  return {
    async load() {
      try { return JSON.parse(await fs.readFile(file, 'utf8')); }
      catch (error) {
        if (error.code === 'ENOENT') return null;
        blocked = true; // Preserve unreadable bytes for the whole session.
        throw error;
      }
    },
    save(value) {
      if (value !== null) {
        if (value.version !== 1 || typeof value.sourceId !== 'string' || typeof value.sourceProjectId !== 'string') throw new Error('Invalid draft recovery.');
        validateProject(value.project); validateProject(value.studio);
      }
      const bytes = JSON.stringify(value); // Snapshot before joining the write queue.
      const operation = queue.then(async () => {
        if (blocked) throw new Error('Unreadable draft recovery retained; recovery writes are disabled.');
        // A null tombstone prevents an older draft coming back after Discard or Apply.
        await atomicWrite(file, bytes);
      });
      queue = operation.catch(() => {});
      return operation;
    },
  };
}
module.exports = { draftRecovery };
