import test from 'node:test';
import assert from 'node:assert/strict';
import { createStatusStore, HEALTHY, helpFor, outputHealth, type HelpSource } from '../src/ui/shell/status-store';

/** A fake element chain: each entry is one element's tag and attributes, the first the hovered one, the last the outermost. */
function chain(...elements: { tag: string; attrs?: Record<string, string> }[]): HelpSource {
  let parent: HelpSource | null = null;
  for (const element of [...elements].reverse()) {
    const attrs = element.attrs ?? {};
    parent = { tagName: element.tag.toUpperCase(), parentElement: parent, getAttribute: name => attrs[name] ?? null };
  }
  return parent!;
}

test('a warning stays until its id clears it', () => {
  const store = createStatusStore();
  let told = 0;
  const off = store.subscribe(() => { told++; });
  store.warn('projector', 'No projector open');
  store.warn('export', 'Export engine unavailable');
  assert.deepEqual(store.get().warnings, [{ id: 'projector', text: 'No projector open' }, { id: 'export', text: 'Export engine unavailable' }]);
  // Other changes leave it alone: there is no timer, and help, the projector and the guard are separate.
  store.setHelp('Black out the projector · B'); store.setProjector({ fps: 60, dropped: 0 }); store.setFlashGuard(true); store.setNote('Ready');
  assert.equal(store.get().note, 'Ready');
  assert.deepEqual(store.get().warnings.map(w => w.id), ['projector', 'export']);
  // The same id again replaces its text in place; another id never clears it.
  store.warn('projector', 'No projector open');
  store.warn('export', null);
  assert.deepEqual(store.get().warnings, [{ id: 'projector', text: 'No projector open' }]);
  store.warn('projector', null);
  assert.deepEqual(store.get().warnings, []);
  // An unchanged value tells nobody.
  const before = told;
  store.warn('projector', null); store.setHelp('Black out the projector · B'); store.setFlashGuard(true); store.setProjector({ fps: 60, dropped: 0 });
  assert.equal(told, before);
  off();
  store.setHelp(null);
  assert.equal(told, before);
});

test('help falls back from data-help to title to aria-label', () => {
  // The nearest data-help wins, on the element or above it.
  assert.equal(helpFor(chain({ tag: 'button', attrs: { title: 'Own title', 'aria-label': 'Label' } }, { tag: 'div', attrs: { 'data-help': 'Written help.' } })), 'Written help.');
  // Then the title, the element's own before its parents'.
  assert.equal(helpFor(chain({ tag: 'button', attrs: { title: 'Black out the projector · B', 'aria-label': 'Blackout' } })), 'Black out the projector · B');
  assert.equal(helpFor(chain({ tag: 'svg' }, { tag: 'button', attrs: { title: 'Undo · ⌘Z' } }, { tag: 'div', attrs: { title: 'Toolbar' } })), 'Undo · ⌘Z');
  // Then a control's aria-label.
  assert.equal(helpFor(chain({ tag: 'span' }, { tag: 'button', attrs: { 'aria-label': 'Toggle layer list' } })), 'Toggle layer list');
  assert.equal(helpFor(chain({ tag: 'div', attrs: { role: 'slider', 'aria-label': 'Keyframe 1' } })), 'Keyframe 1');
  // A region's or a group's label names a place, not what a control does: it is no help.
  assert.equal(helpFor(chain({ tag: 'div' }, { tag: 'section', attrs: { role: 'region', 'aria-label': 'Map' } })), null);
  // Titles written over several lines read as one.
  assert.equal(helpFor(chain({ tag: 'button', attrs: { title: 'Save · ⌘S\nShift-click to save as a new file' } })), 'Save · ⌘S · Shift-click to save as a new file');
  assert.equal(helpFor(chain({ tag: 'button', attrs: { title: '  ' } })), null);
  assert.equal(helpFor(null), null);
});

test('an output that keeps up says nothing; one that does not says what it gave up', () => {
  assert.deepEqual(outputHealth({ level: 0, dropped: 0, dimmed: false, meridianReduced: false }), HEALTHY);
  // An output that has not reported yet, and a hitch of two frames, are not problems.
  assert.deepEqual(outputHealth({}), HEALTHY);
  assert.deepEqual(outputHealth({ dropped: 2 }), HEALTHY);
  assert.deepEqual(outputHealth({ level: 1, dropped: 12, dimmed: true }), { dropped: 12, dimmed: true, quality: 'instruments at 75 %' });
  assert.equal(outputHealth({ level: 3, meridianReduced: true }).quality, 'instruments at 50 %, every other frame');
  // Meridian gives way before Map does, so Map's level alone would say all is well.
  assert.equal(outputHealth({ level: 0, meridianReduced: true }).quality, 'Meridian detail reduced');
});
