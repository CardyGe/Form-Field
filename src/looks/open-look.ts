// The look open in Create (from Map, Perform or the library, draft or not), published by App for the library, which sits
// outside it: a look being edited is never deleted from under its edit.

let open: string | null = null;

/** App says which look Create has open, or null when none is. */
export function setOpenLook(sourceId: string | null): void { open = sourceId; }
/** The source id of the look open in Create, or null. */
export function openLook(): string | null { return open; }

/** Why Delete must leave this look alone because Create has it open, or null when it may go ahead. */
export const openLookRefusal = (sourceId: string, openId: string | null = open): string | null =>
  openId !== null && openId === sourceId ? 'Close the look in Create first.' : null;
