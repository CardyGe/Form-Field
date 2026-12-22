'use strict';

// The application menu, built from the page's command list (src/commands/menu.ts sends the model).
// Generated items show their shortcut but never register it: the keystroke reaches the page's own key handling, so a key
// runs its command once. A click sends the command's id back to the page, which runs it.

const LIMITS = { groups: 10, items: 100, label: 40, id: 100, title: 60, accelerator: 40 };
const ID = /^[A-Za-z0-9_.-]+$/;

const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;

/** The model as { label, items: [{ id, title, accelerator?, enabled? }] }[], copied with only those fields; throws on anything else. */
function validateMenuModel(model) {
  const refuse = () => { throw new TypeError('Expected a menu model.'); };
  if (!Array.isArray(model) || model.length > LIMITS.groups) refuse();
  return model.map(group => {
    if (!group || typeof group !== 'object' || !text(group.label, LIMITS.label) || !Array.isArray(group.items) || group.items.length > LIMITS.items) refuse();
    return {
      label: group.label,
      items: group.items.map(item => {
        if (!item || typeof item !== 'object' || !text(item.id, LIMITS.id) || !ID.test(item.id) || !text(item.title, LIMITS.title)) refuse();
        if (item.accelerator !== undefined && !text(item.accelerator, LIMITS.accelerator)) refuse();
        if (item.enabled !== undefined && typeof item.enabled !== 'boolean') refuse();
        return { id: item.id, title: item.title, ...(item.accelerator === undefined ? {} : { accelerator: item.accelerator }), ...(item.enabled === undefined ? {} : { enabled: item.enabled }) };
      }),
    };
  });
}

// On macOS the menu still sees a key equivalent the page left unhandled. The page has already decided not to run it,
// so the command never runs from there; a text field's ⌘Z, ⌘A, ⌘C, ⌘X and ⌘V still do what the Edit roles do.
const NATIVE = { 'CmdOrCtrl+Z': 'undo', 'Shift+CmdOrCtrl+Z': 'redo', 'CmdOrCtrl+A': 'selectAll', 'CmdOrCtrl+C': 'copy', 'CmdOrCtrl+X': 'cut', 'CmdOrCtrl+V': 'paste' };

// ⌘Q with a projector window open: the room would see the desktop, so Quit asks first, and Cancel is the default.
const QUIT_WHILE_PLAYING = Object.freeze({ type: 'warning', message: 'Quit while the projector is showing?', detail: 'The room will see the desktop.',
  buttons: ['Keep playing', 'Quit'], defaultId: 0, cancelId: 0, noLink: true });

// The studio window's red button: closing it closes the projector window too, and the app stays open.
const CLOSE_WHILE_PLAYING = Object.freeze({ ...QUIT_WHILE_PLAYING, message: 'Close while the projector is showing?', buttons: ['Keep playing', 'Close'] });

/** Whether Quit (or Close) may go ahead: at once with no projector window open; otherwise only when `ask(question)` answers so. */
async function quitAllowed(outputOpen, ask, question = QUIT_WHILE_PLAYING) {
  if (!outputOpen) return true;
  return (await ask(question)).response === 1;
}

/**
 * The template for Menu.buildFromTemplate. `send(id)` delivers a click to the studio page. `quit()` and `hide()`, when given,
 * run the app menu's Quit (⌘Q) and Hide (⌘H) in place of the standard roles.
 */
function menuTemplate(model, { appName, devTools, send, quit, hide }) {
  const generated = label => (model.find(g => g.label === label)?.items ?? []).map(item => ({
    id: item.id, label: item.title, ...(item.accelerator ? { accelerator: item.accelerator } : {}), registerAccelerator: false,
    // Greyed where no command behind it runs. An item standing for a native edit (⌘Z, ⇧⌘Z) stays live, so a text field's
    // own undo still reaches it on a screen with no undo of its own.
    enabled: item.enabled !== false || !!NATIVE[item.accelerator],
    click: (_menuItem, window, event) => {
      if (!event?.triggeredByAccelerator) { send(item.id); return; }
      const native = NATIVE[item.accelerator];
      if (native) window?.webContents?.[native]?.();
    },
  }));
  const withRoles = (items, roles) => (items.length ? [...items, { type: 'separator' }, ...roles] : roles);
  const own = label => (model.some(g => g.label === label) ? [{ label, submenu: generated(label) }] : []);
  const edit = generated('Edit');
  return [
    { label: appName, submenu: [{ role: 'about' }, { type: 'separator' },
      hide ? { label: `Hide ${appName}`, accelerator: 'CmdOrCtrl+H', click: () => hide() } : { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' },
      quit ? { label: `Quit ${appName}`, accelerator: 'CmdOrCtrl+Q', click: () => quit() } : { role: 'quit' }] },
    ...own('File'),
    { label: 'Edit', submenu: [...(edit.length ? edit : [{ role: 'undo' }, { role: 'redo' }]), { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: withRoles(generated('View'), [{ role: 'togglefullscreen' }, ...(devTools ? [{ role: 'toggleDevTools' }] : [])]) },
    ...own('Output'),
    ...own('Tempo'),
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'front' }] },
  ];
}

module.exports = { validateMenuModel, menuTemplate, quitAllowed, QUIT_WHILE_PLAYING, CLOSE_WHILE_PLAYING };
