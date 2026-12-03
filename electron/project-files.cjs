'use strict';

/**
 * Which .formfield file ⌘S may write in place. Only a path the user picked in a native dialog is ever held, so the window can
 * ask to save in place without naming a path. An opened file is held only after the window has taken it (its strict check
 * passed) and confirmed its id; and a project is saved in place only when its id is the file's, so neither a refused Open
 * nor an undone one writes the open project into another file.
 */
function createProjectFile() {
  let current = null; // { path, id }: the save-in-place target
  let pending = null; // the file Open read last, until the window confirms it
  return {
    read(path, id) { pending = { path, id }; },
    /** The window took the file it opened: true when `id` is that file's. Used up either way. */
    adopt(id) {
      const ok = !!pending && typeof id === 'string' && id === pending.id;
      if (ok) current = pending;
      pending = null;
      return ok;
    },
    saved(path, id) { current = { path, id }; },
    forget() { current = null; pending = null; },
    /**
     * The path to write without asking, or null: Save then asks where, as Save As does. Two files may share an id (Save As
     * keeps it), so the window also says which file it shows; that only confirms the held path, it never names one to write.
     */
    inPlace(id, shown) { return current && typeof id === 'string' && id === current.id && typeof shown === 'string' && shown === current.path ? current.path : null; },
  };
}

module.exports = { createProjectFile };
