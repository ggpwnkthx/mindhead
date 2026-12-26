/** What must not come out of a workspace into a terminal or a browser: control characters, and the marks that turn text around. */
export const withoutControls = (text: string): string => text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/g, "");
