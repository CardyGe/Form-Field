import test from 'node:test';
import assert from 'node:assert/strict';
import { AFTER_FORMS, DANCES, bendJoint, figureBones, stamps, type Bone } from '../src/core/afterimage';

const every = (run: (form: number, dance: number, snap: number) => void) => {
  for (let form = 0; form < AFTER_FORMS.length; form++) for (let dance = 0; dance < (form ? 1 : DANCES.length); dance++) for (const snap of [0, 1]) run(form, dance, snap);
};
const apart = (a: Bone[], b: Bone[]) => Math.max(...a.flatMap((bone, i) => [bone.a.map((v, k) => v - b[i].a[k]), bone.b.map((v, k) => v - b[i].b[k])].map(d => Math.hypot(...d))));

test('Every figure closes its round exactly, whole turns included, and fits its row', () => every((form, dance, snap) => {
  const start = figureBones(form, dance, 0, snap, 0), end = figureBones(form, dance, 3, snap, Math.PI * 2);
  assert.ok(apart(start, end) < 1e-9); assert.ok(start.length <= 64, `${start.length} bones`);
}));

test('No joint jumps: over a thousandth of a beat nothing goes further than a fast arm can', () => every((form, dance, snap) => {
  const N = 8000; let before = figureBones(form, dance, 0, snap, 0);
  for (let i = 1; i <= N; i++) {
    const now = figureBones(form, dance, i / N, snap, 0), far = apart(before, now);
    assert.ok(Number.isFinite(far) && far < .03, `${AFTER_FORMS[form]} ${DANCES[dance].name} snap ${snap} jumps ${far.toFixed(3)} m at ${(i / N * 8).toFixed(2)} beats`);
    before = now;
  }
}));

test('A bent arm keeps its length, and a hand out of reach stops at the end of it', () => {
  for (const to of [[.3, .2, .1], [2, 0, 0], [.001, 0, 0]] as [number, number, number][]) {
    const { joint, end } = bendJoint([0, 0, 0], to, .285, .255, [0, -1, 0]);
    assert.ok(Math.abs(Math.hypot(...joint) - .285) < 1e-6); assert.ok(Math.abs(Math.hypot(...joint.map((v, i) => v - end[i])) - .255) < 1e-6);
  }
});

test('Stamped poses stay where they are while they age, and the loop ends as it began', () => {
  const a = stamps(.501, 90, 14), b = stamps(.504, 90, 14);
  assert.deepEqual(a.map(s => s.at), b.map(s => s.at)); assert.ok(b.every((s, i) => s.age > a[i].age));
  assert.ok(a.every((s, i) => !i || s.age < a[i - 1].age), 'oldest first');
  const wrap = (s: ReturnType<typeof stamps>) => s.map(v => [((v.at % 1) + 1) % 1, v.age, v.seed].map(n => +n.toFixed(6)));
  assert.deepEqual(wrap(stamps(0, 90, 14)), wrap(stamps(1, 90, 14)));
});
