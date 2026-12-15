import { usePracticeRobot } from './practice/usePracticeRobot';

// A pretend robot with one arm, running in this page. It puts its data where the hooks
// look for a real robot's, so the components work the same with either.
export function PracticeRobot() {
  usePracticeRobot();
  return <p>Try it: press Raise Arm, then set P to 4 and press it again.</p>;
}
