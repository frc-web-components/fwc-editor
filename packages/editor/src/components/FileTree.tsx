import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { dirname } from '../lib/path';
import { workspace } from '../workspace';
import { PreviewButton } from './PreviewButton';
import { PencilIcon, PlayIcon, TrashIcon } from './icons';
import { askText } from './TextPrompt';

interface TreeNode {
  name: string;
  path: string;
  children?: Map<string, TreeNode>;
}

function buildTree(paths: string[]): TreeNode {
  const root: TreeNode = { name: '', path: '', children: new Map() };
  for (const p of paths) {
    let node = root;
    const parts = p.split('/').filter(Boolean);
    parts.forEach((part, i) => {
      const path = node.path + '/' + part;
      if (!node.children!.has(part)) node.children!.set(part, { name: part, path, children: i < parts.length - 1 ? new Map() : undefined });
      node = node.children!.get(part)!;
      if (i < parts.length - 1 && !node.children) node.children = new Map();
    });
  }
  return root;
}

const sortNodes = (m: Map<string, TreeNode>) =>
  [...m.values()].sort((a, b) => (!!b.children !== !!a.children ? (b.children ? 1 : -1) : a.name.localeCompare(b.name)));

export function FileTree() {
  const paths = useStore(workspace.store, (s) => s.paths);
  const active = useStore(workspace.store, (s) => s.activePath);
  const dirty = useStore(workspace.store, (s) => s.dirty);
  const previewed = useStore(workspace.store, (s) => s.componentPreview?.path);
  // Folders start collapsed. The folders above the active file are expanded so it stays visible.
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selectedDir, setSelectedDir] = useState('/src');
  const upload = useRef<HTMLInputElement>(null);
  const tree = useMemo(() => buildTree(paths), [paths]);

  useEffect(() => {
    if (!active) return;
    setExpanded((s) => {
      const n = new Set(s);
      for (let d = dirname(active); d !== '/' && d !== ''; d = dirname(d)) n.add(d);
      return n.size === s.size ? s : n;
    });
  }, [active]);

  const toggle = (p: string) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (n.has(p)) n.delete(p);
      else n.add(p);
      return n;
    });

  const newFile = async () => {
    const base = selectedDir === '/' ? '' : selectedDir.replace(/^\//, '') + '/';
    const name = await askText('New file path (folders are created as needed):', base);
    if (name && !name.endsWith('/')) void workspace.createFile('/' + name);
  };

  const rename = async (path: string) => {
    const to = await askText('Rename / move to:', path.slice(1));
    if (to) void workspace.renamePath(path, '/' + to);
  };

  const remove = (path: string, isDir: boolean) => {
    if (confirm(`Delete ${isDir ? 'folder' : 'file'} ${path}?`)) void workspace.deletePath(path);
  };

  const render = (node: TreeNode, depth: number): React.ReactNode =>
    sortNodes(node.children!).map((n) => {
      const isDir = !!n.children;
      const open = isDir && expanded.has(n.path);
      return (
        <div key={n.path}>
          <div
            className={'tree-row' + (n.path === active ? ' active' : '') + (isDir && n.path === selectedDir ? ' selected-dir' : '')}
            style={{ paddingLeft: 8 + depth * 12 }}
            title={n.path}
            onClick={() => {
              if (isDir) {
                toggle(n.path);
                setSelectedDir(n.path);
              } else {
                workspace.openFile(n.path);
                setSelectedDir(dirname(n.path));
              }
            }}
          >
            <span className="tree-icon">{isDir ? (open ? '▾' : '▸') : ''}</span>
            <span className={'tree-name' + (dirty.includes(n.path) ? ' dirty' : '')}>{n.name}</span>
            {/* The actions show on hover, left of the preview button, so it doesn't move. */}
            <span className="tree-actions">
              <button title="Rename / move" onClick={(e) => (e.stopPropagation(), void rename(n.path))}>
                <PencilIcon />
              </button>
              <button className="danger" title="Delete" onClick={(e) => (e.stopPropagation(), remove(n.path, isDir))}>
                <TrashIcon />
              </button>
            </span>
            {!isDir && workspace.componentsIn(n.path).length > 0 && (
              <PreviewButton path={n.path} className={'tree-preview' + (previewed === n.path ? ' on' : '')} title="Preview a component in this file">
                <PlayIcon />
              </PreviewButton>
            )}
          </div>
          {open && render(n, depth + 1)}
        </div>
      );
    });

  return (
    <div className="file-tree">
      <div className="panel-toolbar">
        <span className="panel-title">Files</span>
        <button onClick={() => void newFile()} title="New file">+ File</button>
        <button onClick={() => upload.current?.click()} title={`Upload files into ${selectedDir}`}>Upload</button>
        <input
          ref={upload}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) void workspace.uploadFiles(selectedDir, e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      <div className="tree-scroll" onClick={(e) => e.target === e.currentTarget && setSelectedDir('/')}>
        {render(tree, 0)}
      </div>
    </div>
  );
}
