import { usePracticeRobot } from './practice/usePracticeRobot';

// A pretend robot with one arm, running in this page. It fills NetworkTables with mock
// data, so the components read it with the same hooks as a real robot's.
export function PracticeRobot() {
  usePracticeRobot();
  return <p>Try it: press Raise Arm, then set P to 4 and press it again.</p>;
}
