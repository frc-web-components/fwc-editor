import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import useNt4Store from '../store/useNt4Store.js';

/** A NetworkTables table: its own value, if it's a topic, and its subtables. */
export interface NTNode {
  value?: unknown;
  hasValue: boolean;
  children: Record<string, NTNode>;
}

/**
 * The values of every topic under `key`, by their path below it, such as
 * "Arm/angle". The record only changes when one of those values does.
 */
export function useNTSubtree(key: string): Record<string, unknown> {
  const prefix = key.endsWith('/') ? key : `${key}/`;
  return useNt4Store(
    useShallow((state) => {
      const values: Record<string, unknown> = {};
      for (const [name, topic] of Object.entries(state.topics)) {
        if (name.startsWith(prefix)) values[name.slice(prefix.length)] = topic.value;
      }
      return values;
    }),
  );
}

/** Topic values by path, as from useNTSubtree, turned into a tree of tables. */
export function buildNTTree(values: Record<string, unknown>): NTNode {
  const root: NTNode = { hasValue: false, children: {} };
  for (const [path, value] of Object.entries(values)) {
    let node = root;
    for (const part of path.split('/')) {
      node.children[part] ??= { hasValue: false, children: {} };
      node = node.children[part];
    }
    node.value = value;
    node.hasValue = true;
  }
  return root;
}

/** The tree of tables under `key`. */
export function useNTTree(key: string): NTNode {
  const values = useNTSubtree(key);
  return useMemo(() => buildNTTree(values), [values]);
}

export function hasChildren(node: NTNode | undefined): node is NTNode {
  return !!node && Object.keys(node.children).length > 0;
}
