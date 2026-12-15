// "Publish…" in the workspace's top bar opens this hand-off dialog (chat v2, F14). Manasites never
// publishes a theme: a wrong click on a live store takes the shop down, and after a publish the chat
// can no longer change that theme. The person publishes in Shopify; this dialog says how.
import { ExternalLink } from 'lucide-react';
import { ShellDialog } from './shellParts';

export const PUBLISH_TITLE = 'Publish this theme in Shopify';

export function PublishDialog({ open, onClose, themeName, onOpenThemes }: {
  open: boolean;
  onClose: () => void;
  /** The draft theme's name in Shopify, or null when it is not known. */
  themeName: string | null;
  /** Opens the store's themes page in Shopify (a new tab; the person's own browser on the desktop). */
  onOpenThemes: () => void;
}) {
  return (
    <ShellDialog
      open={open} onClose={onClose} title={PUBLISH_TITLE}
      foot={<>
        <button type="button" className="cw-dbtn" onClick={onClose}>Close</button>
        <button type="button" className="cw-dbtn cw-dbtn--main" onClick={() => { onOpenThemes(); onClose(); }}><ExternalLink aria-hidden />Open Themes in Shopify</button>
      </>}
    >
      <p>Manasites does not publish for you. Your current theme stays live until you press Publish in Shopify.</p>
      <ol className="cw-steps">
        <li><span>1</span><p>Open your themes in Shopify.</p></li>
        <li><span>2</span><p>{themeName ? <>Find the draft theme <b>“{themeName}”</b>.</> : 'Find the draft theme that Manasites made.'}</p></li>
        <li><span>3</span><p>Press Publish there.</p></li>
      </ol>
      <p className="cw-dlg__note">After you publish, this chat can no longer change that theme. Press Rebuild on the build page to get a new draft.</p>
    </ShellDialog>
  );
}
