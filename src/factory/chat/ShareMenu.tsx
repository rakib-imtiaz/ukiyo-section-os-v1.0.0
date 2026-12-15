// "Share" in the workspace's top bar (chat v2, F12). It shares links that exist: the draft theme's
// preview link and the theme zip. There is no public page of a chat: a build chat holds store and
// business data. A theme zip build has no store, so it offers the zip only.
import { Download, Link2, Share } from 'lucide-react';
import { Menu, type MenuItem } from './shellParts';

/** Starts the download of a file the server sends (the theme zip). */
export function downloadFile(url: string, name: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** The Share items for a build. Also used by the "⋯" menu when the window is narrow. */
export function shareItems({ delivery, previewUrl, zip, onCopyPreview }: {
  delivery: 'store' | 'download';
  previewUrl: string | null;
  zip: { url: string; name: string } | null;
  onCopyPreview: (url: string) => void;
}): MenuItem[] {
  const items: MenuItem[] = [];
  if (delivery === 'store') {
    items.push({
      key: 'copy-preview', label: 'Copy preview link', icon: <Link2 />,
      note: previewUrl ? 'Opens the draft theme. Works for people who can open this store.' : 'The draft theme is not ready yet.',
      disabled: !previewUrl, onSelect: () => { if (previewUrl) onCopyPreview(previewUrl); },
    });
  }
  if (zip || delivery === 'download') {
    items.push({
      key: 'zip', label: 'Download theme zip', icon: <Download />,
      note: zip ? 'For Shopify’s theme import.' : 'The theme zip is not ready yet.',
      disabled: !zip, onSelect: () => { if (zip) downloadFile(zip.url, zip.name); },
    });
  }
  return items;
}

export function ShareMenu(props: Parameters<typeof shareItems>[0]) {
  const items = shareItems(props);
  if (!items.length) return null;
  return (
    <Menu label="Share" title="Share the draft theme or the theme zip" triggerClassName="cw-tbtn" width={300}
      trigger={<><Share aria-hidden /><span>Share</span></>} items={items} />
  );
}
