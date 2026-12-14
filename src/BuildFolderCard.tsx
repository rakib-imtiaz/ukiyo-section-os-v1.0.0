// Settings → General (desktop app only): "This computer": the build folder, and the developer tools switch
// for internal copies. Both were rows of the Connections page; that page is gone (owner notes 2026-12-13:
// "Build folder → Settings, first topic (General)"). Flat rows like the rest of Settings
// (src/settings/SettingsLayout.tsx); App.tsx hands it to factory/SettingsPanel.tsx as `general`.
import { FolderOpen, TerminalSquare } from 'lucide-react';
import { Switch } from './factory/ui';
import { Group } from './settings/SettingsLayout';

export function BuildFolderCard({ folder, onChangeFolder, developer }: {
  /** The build folder's name; null when none is chosen yet. */
  folder: string | null;
  onChangeFolder: () => void;
  /** Internal copies: Terminal and Browser in the rail. Left out in the customer edition. */
  developer?: { on: boolean; onChange: (on: boolean) => void } | null;
}) {
  return (
    <Group title="This computer" className="build-folder-card">
      <div className="st-row">
        <div className="st-row__text">
          <p className="st-row__title"><FolderOpen className="st-row__icon" aria-hidden /> Build folder</p>
          <p className="st-row__help st-row__path" title={folder ?? undefined}>{folder ?? 'No folder chosen'}</p>
        </div>
        <div className="st-row__control"><button type="button" className="st-btn" onClick={onChangeFolder}>Change</button></div>
      </div>
      {developer && (
        <div className="st-row">
          <div className="st-row__text">
            <p className="st-row__title"><TerminalSquare className="st-row__icon" aria-hidden /> Developer tools</p>
            <p className="st-row__help">Terminal and Browser in the side rail. Not needed to build stores.</p>
          </div>
          <div className="st-row__control"><Switch checked={developer.on} onCheckedChange={developer.onChange} aria-label="Show developer tools" /></div>
        </div>
      )}
    </Group>
  );
}
