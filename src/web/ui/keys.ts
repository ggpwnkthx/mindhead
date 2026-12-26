/** Mindhead's own shortcuts, and how they are written. */

export const mac = /Mac|iPhone|iPad/.test(navigator.userAgent);
/** Ctrl belongs to the terminal, so elsewhere than on a Mac Mindhead's own shortcuts are with Ctrl and Shift. */
export const isMod = (e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }) => !e.altKey && (mac ? e.metaKey && !e.ctrlKey && !e.shiftKey : e.ctrlKey && e.shiftKey);
export const keyName = (key: string) => (mac ? `⌘${key}` : `Ctrl+Shift+${key}`);
/** For the few that are with Ctrl alone, on a Mac too. */
export const ctrlName = (key: string) => (mac ? `⌃${key}` : `Ctrl+${key}`);
