/**
 * Sound on a control of Play. One link moves everything the control moves, from where the hand has it towards its end; on an
 * effect's `in` it opens and closes the amount the hand gave it. The links belong to the layer, as its settings' own do, so they
 * go wherever the look goes. What they do is worked out in mix/board.ts.
 */
/** `src.0`, `chrome.2`, or `chrome.in` for how much of it there is. */
export const handTarget = (id: string): string => `hand.${id}`;
export const isHandTarget = (target: string): boolean => /^hand\.[a-zA-Z0-9]{1,24}\.(in|\d{1,2})$/.test(target);
export const handOf = (target: string): string => target.slice(5);
export const isHandOf = (target: string, device: string): boolean => target.startsWith(`hand.${device}.`);
