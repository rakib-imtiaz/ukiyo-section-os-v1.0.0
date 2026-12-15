// Keyboard shortcuts of the Live code workspace (chat v2, F20). Pure: BuildChat.tsx listens on the
// window and calls shortcutFor(); the help dialog shows SHORTCUT_LIST. Rules:
// - On a Mac, Ctrl is Cmd.
// - Keys with no modifier ("/", "?") work only when the cursor is not in a text field.
// - No key applies a plan, publishes, deletes without a dialog or stops a run: those need a click.
// - While a dialog is open, no key here does anything (the dialog handles Esc itself).
// Enter, Shift+Enter and Up arrow belong to the composer; F2 and Delete to a chat row (ChatRail.tsx).

export type ShortcutAction = 'focusBox' | 'newChat' | 'toggleRail' | 'searchChats' | 'toggleChat' | 'desktop' | 'phone' | 'code' | 'help';

/** The part of a KeyboardEvent the rules read (tests pass a plain object). */
export interface KeyInput { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }

/** The person types in a text field, a select or an editable area: plain keys go to the field. */
export function isTyping(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element || typeof element.tagName !== 'string') return false;
  const tag = element.tagName.toLowerCase();
  if (tag === 'textarea' || tag === 'select') return true;
  if (tag === 'input') {
    const type = (element as HTMLInputElement).type?.toLowerCase() ?? 'text';
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file'].includes(type);
  }
  return Boolean(element.isContentEditable);
}

export const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');

/** The action of a key, or null. `typing`: the focus is in a text field. `dialog`: a dialog is open. */
export function shortcutFor(event: KeyInput, options: { mac: boolean; typing: boolean; dialog: boolean }): ShortcutAction | null {
  if (options.dialog) return null;
  const mod = options.mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  const code = event.code ?? '';
  // Ctrl (Cmd) + key: work in a text field too.
  if (mod && !event.altKey && !event.shiftKey) {
    if (code === 'KeyB' || event.key.toLowerCase() === 'b') return 'toggleRail';
    if (code === 'KeyK' || event.key.toLowerCase() === 'k') return 'searchChats';
    if (code === 'Backslash' || event.key === '\\') return 'toggleChat';
    return null;
  }
  // Alt + key (Option on a Mac changes the letter, so read the key's place: event.code).
  if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
    if (code === 'KeyN') return 'newChat';
    if (code === 'Digit1') return 'desktop';
    if (code === 'Digit2') return 'phone';
    if (code === 'Digit3') return 'code';
    return null;
  }
  if (event.ctrlKey || event.metaKey || event.altKey || options.typing) return null;
  if (event.key === '/') return 'focusBox';
  if (event.key === '?') return 'help';
  return null;
}

/** The rows of the "Keyboard shortcuts" dialog, in the order of the plan (F20). */
export function shortcutList(mac: boolean): Array<{ keys: string[]; what: string }> {
  const mod = mac ? '⌘' : 'Ctrl';
  const alt = mac ? '⌥' : 'Alt';
  return [
    { keys: ['Enter'], what: 'Send' },
    { keys: ['Shift', 'Enter'], what: 'New line' },
    { keys: ['Esc'], what: 'Close the open menu or dialog. If none: Back' },
    { keys: ['↑'], what: 'Edit the last request (empty box)' },
    { keys: ['/'], what: 'Put the cursor in the box' },
    { keys: [alt, 'N'], what: 'New chat' },
    { keys: [mod, 'B'], what: 'Show or hide the chat list' },
    { keys: [mod, 'K'], what: 'Search chats' },
    { keys: [mod, '\\'], what: 'Show or hide the chat column' },
    { keys: [alt, '1'], what: 'Desktop picture' },
    { keys: [alt, '2'], what: 'Phone picture' },
    { keys: [alt, '3'], what: 'Code' },
    { keys: ['F2'], what: 'Rename the chat (on a chat row)' },
    { keys: ['Delete'], what: 'Delete the chat (on a chat row, asks first)' },
    { keys: ['?'], what: 'Show this list' },
  ];
}
