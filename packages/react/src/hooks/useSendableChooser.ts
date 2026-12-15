import { useCallback, useMemo } from 'react';
import { tableKey, tune } from './publish.js';
import { useNTSubtree } from './useNTTree.js';
import { str, strings } from './values.js';

export interface SendableChooserState {
  /** Whether the robot has published the chooser. */
  exists: boolean;
  /** The choices. */
  options: readonly string[];
  /** The robot's default choice. */
  default: string;
  /** The choice picked on a dashboard or, until one is, the one the robot is using. */
  selected: string;
  /** The choice the robot is using. It differs from `selected` until the robot gets the pick. */
  active: string;
  /** Picks a choice. */
  setSelected: (option: string) => void;
}

/**
 * A chooser, such as the autonomous routine picker: a WPILib SendableChooser put on
 * SmartDashboard ("/SmartDashboard/Auto Chooser") or a WPILib 2027 Selectable
 * ("/Tunables/Auto").
 *
 * ```tsx
 * const auto = useSendableChooser('/SmartDashboard/Auto Chooser');
 * <select value={auto.selected} onChange={(ev) => auto.setSelected(ev.target.value)}>
 *   {auto.options.map((option) => <option key={option}>{option}</option>)}
 * </select>
 * ```
 *
 * For the SendableChooser component: `<SendableChooser {...auto} onChange={auto.setSelected} />`.
 *
 * Show the driver when `active` isn't `selected`: the robot hasn't got the pick. When robot
 * code restarts, it goes back to its default, and so does `selected`.
 */
export function useSendableChooser(key: string): SendableChooserState {
  const table = tableKey(key);
  const topics = useNTSubtree(table);
  const setSelected = useCallback((option: string) => tune(`${table}/selected`, option, 'string'), [table]);

  return useMemo(() => {
    const options = strings(topics.options);
    const defaultOption = str(topics.default);
    // A Selectable has no "active" topic: the robot uses the value it took, if that's
    // still one of the options, and otherwise the default.
    const taken = str(topics['selected/value']);
    const active = str(topics.active) || (options.includes(taken) ? taken : defaultOption);
    const picked = str(topics['selected/tune']) || taken || str(topics.selected);
    return {
      exists: topics.options !== undefined,
      options,
      default: defaultOption,
      selected: picked || active,
      active,
      setSelected,
    };
  }, [topics, setSelected]);
}
