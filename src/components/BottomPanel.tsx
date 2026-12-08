import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { workspace } from '../workspace';
import { ConsolePanel } from './Preview';
import { PropsPanel } from './PropsPanel';

type Tab = 'props' | 'console';

/** The panel under the preview: the previewed component's props, and the console. */
export function BottomPanel() {
  const target = useStore(workspace.store, (s) => s.componentPreview);
  const errors = useStore(workspace.store, (s) => s.console.reduce((n, e) => n + (e.level === 'error' ? e.count : 0), 0));
  const [tab, setTab] = useState<Tab>(target ? 'props' : 'console');
  // Previewing a component opens its props; showing the whole app again, the console.
  useEffect(() => setTab(target ? 'props' : 'console'), [target]);
  const shown: Tab = target ? tab : 'console';

  const tabs = (
    <div className="panel-tabs" role="tablist">
      {target && (
        <button role="tab" aria-selected={shown === 'props'} className={shown === 'props' ? 'active' : ''} onClick={() => setTab('props')}>
          Props
        </button>
      )}
      <button role="tab" aria-selected={shown === 'console'} className={shown === 'console' ? 'active' : ''} onClick={() => setTab('console')}>
        Console
        {errors > 0 && (
          <span className="tab-badge error" title={`${errors} error${errors === 1 ? '' : 's'}`}>
            {errors}
          </span>
        )}
      </button>
    </div>
  );
  return shown === 'props' ? <PropsPanel tabs={tabs} /> : <ConsolePanel tabs={tabs} />;
}
