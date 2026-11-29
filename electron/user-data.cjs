'use strict';

// This build keeps its own user-data folder, so it never rewrites the files of the show build installed beside it.
// The show build's working files are copied once when the folder is new; nothing in the show build's folder is written.

const fs = require('node:fs');
const path = require('node:path');

const FOLDER = 'Form & Field One Shell';
/** The working files worth starting from: the show, the project, Camera's settings, granted videos and installation mode. */
const SEEDED = ['map-autosave.formshow', 'autosave.formfield', 'live-settings.json', 'granted-videos.json', 'installation.json'];

/** The folder this build uses, next to the show build's. */
const userDataFor = appData => path.join(appData, FOLDER);

/** Copies each file the new folder lacks from the other build's folder; never overwrites, never writes to `from`. Returns the names copied. */
function seedUserData(from, to) {
  const copied = [];
  for (const name of SEEDED) {
    const source = path.join(from, name), target = path.join(to, name);
    try {
      if (!fs.existsSync(source) || fs.existsSync(target)) continue;
      fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
      copied.push(name);
    } catch { /* a file that cannot be copied is simply not carried over */ }
  }
  return copied;
}

module.exports = { FOLDER, SEEDED, userDataFor, seedUserData };
