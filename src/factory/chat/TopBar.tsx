// The Live code workspace's top bar (chat v2, F19), 48 px, one row that never wraps. Left to right:
// Back · chat list toggle · build name · match · (space) · Desktop / Phone / Code · the "V5" versions
// menu · Share · Publish… · full preview · "⋯". The build name cuts with "…" (whole in the tooltip).
// Under 1100 px Share and Publish… move into "⋯". On phones (under 840 px, F23): Back · the open
// chat's title (a tap opens the chat list) · versions · "⋯", and a second row switches Chat / Page / Code.
import { ArrowLeft, ChevronDown, Code2, Keyboard, Maximize2, MessagesSquare, Minimize2, Monitor, MoreHorizontal, PanelLeft, PanelLeftClose, PanelRight, Smartphone, Upload, ExternalLink } from 'lucide-react';
import { matchPct } from '../match';
import type { TopBarProps } from './contract';
import { Menu, type MenuItem, NARROW_BAR, ONE_PANE } from './shellParts';
import { ShareMenu, shareItems } from './ShareMenu';
import { Versions } from './VersionMenu';

export function TopBar(props: TopBarProps & {
  /** The window's width (layout rules of plan 5.1). */
  width: number;
  /** The server keeps chats (v2): the chat list toggle shows. */
  chatsOn: boolean;
  /** "Copy preview link". */
  onCopyPreview: (url: string) => void;
  /** Versions: the chat a version was made in. */
  chatTitleOf?: (chatId: string) => string | null;
  openChatId?: string | null;
  /** The draft theme on the page now (phones: in "⋯"). */
  pageUrl?: string | null;
}) {
  const { name, match, building, chatTitle, railOpen, onToggleRail, versions, busy, total, onRollBack, onView, mode, onMode, pane, onPane,
    previewUrl, zip, delivery, onPublish, fullPreview, onToggleFullPreview, onBack, backRef, onShortcuts, width, chatsOn, onCopyPreview } = props;
  const phone = width < ONE_PANE;
  const narrow = width < NARROW_BAR;
  const touch = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const share = shareItems({ delivery, previewUrl, zip, onCopyPreview });
  const publish: MenuItem | null = delivery === 'store'
    ? { key: 'publish', label: 'Publish…', note: 'How to publish in Shopify', icon: <Upload />, onSelect: onPublish }
    : null;
  const more: MenuItem[] = [
    ...(narrow ? share : []),
    ...(narrow && publish ? [publish] : []),
    ...(phone && props.pageUrl ? [{ key: 'open-draft', label: 'Open draft theme', note: 'The store may ask for its password.', icon: <ExternalLink />, onSelect: () => window.open(props.pageUrl!, '_blank', 'noopener') }] : []),
    ...(!touch ? [{ key: 'keys', label: 'Keyboard shortcuts', note: 'Press ? to show them', icon: <Keyboard />, divider: narrow, onSelect: onShortcuts }] : []),
  ];
  const versionsMenu = versions.length > 0 && (
    <Versions versions={versions} busy={busy} total={total} onRollBack={onRollBack} onView={onView} chatTitle={props.chatTitleOf} openChatId={props.openChatId} />
  );
  const moreMenu = more.length > 0 && <Menu label="More" title="More" trigger={<MoreHorizontal aria-hidden />} items={more} width={290} />;

  if (phone) {
    return (
      <header className="cw-top cw-top--phone">
        <div className="cw-top__row">
          <button ref={backRef} type="button" className="cw-icon cw-back--icon" onClick={onBack} aria-label="Back to the build" title="Back to the build (Esc)"><ArrowLeft aria-hidden /></button>
          {chatsOn ? (
            <button type="button" className="cw-top__chat" onClick={onToggleRail} aria-expanded={railOpen} aria-label={`Chats. Open: ${chatTitle ?? 'chat'}`}>
              <small title={name}>{name}</small>
              <b><span>{chatTitle ?? 'Chat'}</span><ChevronDown aria-hidden /></b>
            </button>
          ) : (
            <div className="cw-top__chat is-static"><small>{building ? 'Building' : 'Live code'}</small><b title={name}><span>{name}</span></b></div>
          )}
          {versionsMenu}
          {moreMenu}
        </div>
        <div className="cw-switch" role="group" aria-label="Show">
          <button type="button" aria-pressed={pane === 'chat'} onClick={() => onPane('chat')}><MessagesSquare aria-hidden />Chat</button>
          <button type="button" aria-pressed={pane === 'page' && mode !== 'code'} onClick={() => { if (mode === 'code') onMode('desktop'); onPane('page'); }}><PanelRight aria-hidden />Page</button>
          <button type="button" aria-pressed={pane === 'page' && mode === 'code'} onClick={() => { onMode('code'); onPane('page'); }}><Code2 aria-hidden />Code</button>
        </div>
      </header>
    );
  }

  return (
    <header className="cw-top">
      <button ref={backRef} type="button" className="cw-back" onClick={onBack} title="Back to the build (Esc)"><ArrowLeft aria-hidden /><span>Back</span></button>
      <span className="cw-top__sep" aria-hidden />
      {chatsOn && (
        <button type="button" className={`cw-icon${railOpen ? ' is-on' : ''}`} aria-pressed={railOpen} onClick={onToggleRail}
          aria-label={railOpen ? 'Hide the chat list' : 'Show the chat list'} title={`${railOpen ? 'Hide' : 'Show'} the chat list (Ctrl+B)`}>
          {railOpen ? <PanelLeftClose aria-hidden /> : <PanelLeft aria-hidden />}
        </button>
      )}
      <div className="cw-title">
        <h2 title={name}>{name}</h2>
        {match != null && <span className="cw-match" title="How close the draft theme is to your website, from the last check">Match <b>{`${matchPct(match)}%`}</b></span>}
        {building && <span className="cw-live" role="status"><i aria-hidden />Building</span>}
      </div>
      <div className="cw-tools">
        <div className="cw-seg" role="group" aria-label="Right pane">
          <button type="button" aria-pressed={mode === 'desktop'} onClick={() => onMode('desktop')} title="Desktop picture (Alt+1)"><Monitor aria-hidden /><span>Desktop</span></button>
          <button type="button" aria-pressed={mode === 'mobile'} onClick={() => onMode('mobile')} title="Phone picture (Alt+2)"><Smartphone aria-hidden /><span>Phone</span></button>
          <button type="button" aria-pressed={mode === 'code'} onClick={() => onMode('code')} title="Theme code (Alt+3)"><Code2 aria-hidden /><span>Code</span></button>
        </div>
        {versionsMenu}
        {!narrow && <span className="cw-top__sep" aria-hidden />}
        {!narrow && <ShareMenu delivery={delivery} previewUrl={previewUrl} zip={zip} onCopyPreview={onCopyPreview} />}
        {!narrow && delivery === 'store' && (
          <button type="button" className="cw-tbtn cw-tbtn--line" onClick={onPublish} title="How to publish this theme in Shopify. Manasites does not publish for you."><Upload aria-hidden /><span>Publish…</span></button>
        )}
        <button type="button" className={`cw-icon${fullPreview ? ' is-on' : ''}`} aria-pressed={fullPreview} onClick={onToggleFullPreview}
          aria-label={fullPreview ? 'Show the chat' : 'Show the page only'} title={`${fullPreview ? 'Show the chat' : 'Show the page only'} (Ctrl+\\)`}>
          {fullPreview ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
        </button>
        {moreMenu}
      </div>
    </header>
  );
}
