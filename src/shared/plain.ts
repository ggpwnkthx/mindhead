/** What must not come out of a workspace into a terminal or a browser: control characters, and the marks that turn text around. */
export const withoutControls = (text: string): string => text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/g, "");

/** What is left of a text that is typed into a terminal: whatever it quotes, it doesn't get to press keys. */
export const typable = (text: string): string => text.replaceAll("\r\n", "\n").replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "");

/** Is there nothing in it that anybody could see? Typed, it would only be the Enter after it, and that can answer a prompt. */
export const isBlank = (text: string): boolean => !/[^\s\p{Cc}\p{Cf}\p{Z}\p{Default_Ignorable_Code_Point}]/u.test(text);
