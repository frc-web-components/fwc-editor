import { useMemo } from 'react';
import { cx, useStyles, useSyncedState } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-scoring-grid {
  display: inline-block;
  width: 550px;
  height: 380px;
}
.fwc-scoring-grid-grid {
  display: grid;
  grid-template-columns: repeat(9, calc(100% / 9));
  grid-template-rows: repeat(3, calc(100% / 3));
  height: 100%;
  width: 100%;
  grid-auto-flow: dense;
}
.fwc-scoring-grid-link {
  border: 5px solid black;
  border-radius: 10px;
  margin: 5px;
  box-sizing: border-box;
  pointer-events: none;
}
.fwc-scoring-grid-node {
  display: block;
  color: black;
  font-size: 2em;
  height: 100%;
  border: 1px solid black;
  box-sizing: border-box;
  cursor: pointer;
}
`;

function columnOf(id: number, reverse = false) {
  return reverse ? 9 - ((id - 1) % 9) : 1 + ((id - 1) % 9);
}

function rowOf(id: number, reverse = false) {
  return reverse ? 3 - Math.floor((id - 1) / 9) : Math.floor((id - 1) / 9) + 1;
}

const NODE_IDS = Array.from({ length: 27 }, (_, i) => i + 1);

const cubeStyle = { fill: 'rgb(150,0,255)', strokeWidth: 1, stroke: 'rgb(0,0,0)' };
const coneStyle = { fill: 'rgb(255,200,0)', strokeWidth: 1, stroke: 'rgb(0,0,0)' };

function nodeBackground(id: number, selected: boolean) {
  if (selected) return 'green';
  if (id >= 1 && id <= 9) return 'lightgray';
  if ((id - 1) % 3 === 1) return 'purple';
  return 'yellow';
}

function Node({ id, selected, cubes, cones, onClick }: { id: number; selected: boolean; cubes: number; cones: number; onClick: () => void }) {
  return (
    <div className="fwc-scoring-grid-node" style={{ backgroundColor: nodeBackground(id, selected) }} onClick={onClick}>
      <div style={{ textAlign: 'center', marginBlock: 'auto' }}>{id}</div>
      <svg viewBox="-2 -2 28 28" style={{ marginRight: 8, width: '100%', height: '100%', pointerEvents: 'none' }}>
        {cubes > 1 && (
          <>
            <polygon points="8,8 8,20 20,20, 20,8" style={cubeStyle} />
            <polygon points="4,4 4,16 16,16, 16,4" style={cubeStyle} />
          </>
        )}
        {cubes === 1 && <polygon points="6,6 6,18 18,18, 18,6" style={cubeStyle} />}
        {cones > 1 && (
          <>
            <polygon points="13,8 11,8 8,22 5,22 19,22 16,22" style={coneStyle} />
            <polygon points="13,4 11,4 8,18 5,18 19,18 16,18" style={coneStyle} />
          </>
        )}
        {cones === 1 && <polygon points="13,6 11,6 8,20 5,20 19,20 16,20" style={coneStyle} />}
      </svg>
    </div>
  );
}

export interface ScoringGridProps extends StyleProps {
  /** The selected node, 1 to 27. 0 selects none. */
  selection?: number;
  /** Nodes with a cube scored, listed once per cube. */
  cubesScored?: readonly number[];
  /** Nodes with a cone scored, listed once per cone. */
  conesScored?: readonly number[];
  /** Don't outline links of three scored nodes in a row. */
  hideLinks?: boolean;
  /** Flip the grid top to bottom. */
  reverseRow?: boolean;
  /** Flip the grid left to right. */
  reverseCol?: boolean;
  /** Called with the node clicked, or 0 when the selected node is clicked again. */
  onSelect?: (nodeId: number) => void;
}

/** The 2023 Charged Up scoring grid: 27 nodes with the cubes and cones scored on them. */
export function ScoringGrid({
  selection = 0,
  cubesScored = [],
  conesScored = [],
  hideLinks = false,
  reverseRow = false,
  reverseCol = false,
  onSelect,
  className,
  style,
}: ScoringGridProps) {
  useStyles('scoring-grid', css);
  const [selected, setSelected] = useSyncedState(selection);

  const links = useMemo(() => {
    const leftOfLinks: number[] = [];
    const scored = cubesScored.concat(conesScored);
    for (let row = 0; row < 3; row += 1) {
      for (let column = 1; column <= 7; column += 1) {
        const id = row * 9 + column;
        if (scored.includes(id) && scored.includes(id + 1) && scored.includes(id + 2)) {
          leftOfLinks.push(id);
          column += 2;
        }
      }
    }
    return leftOfLinks;
  }, [cubesScored, conesScored]);

  return (
    <div className={cx('fwc-scoring-grid', className)} style={style}>
      <div className="fwc-scoring-grid-grid">
        {NODE_IDS.map((id) => (
          <div key={id} style={{ gridColumn: columnOf(id, reverseCol), gridRow: rowOf(id, reverseRow) }}>
            <Node
              id={id}
              selected={selected === id}
              cubes={cubesScored.filter((x) => x === id).length}
              cones={conesScored.filter((x) => x === id).length}
              onClick={() => {
                const next = selected === id ? 0 : id;
                setSelected(next);
                onSelect?.(next);
              }}
            />
          </div>
        ))}
        {!hideLinks &&
          links.map((id) => (
            <div
              key={`link${id}`}
              className="fwc-scoring-grid-link"
              style={{
                gridColumn: `${Math.min(columnOf(id, reverseCol), columnOf(id + 2, reverseCol))} / span 3`,
                gridRow: rowOf(id, reverseRow),
              }}
            />
          ))}
      </div>
    </div>
  );
}

export default ScoringGrid;
