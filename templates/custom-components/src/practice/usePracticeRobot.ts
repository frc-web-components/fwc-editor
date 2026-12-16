import { useEffect } from 'react';
import { useNt4Store } from '@frc-web-components/react';
import { TOPICS } from '../topics';
import { CAMERA_PICTURE } from './camera';

// The practice robot: an arm, moved by a PID controller. It stands in for robot code, so
// you don't need to understand this file to make components.
//
// useNt4Store.mock() fills NetworkTables with the topics WPILib 2026 would publish, so the
// hooks read them as they would a real robot's. The Sources tab shows them too.

const AUTO = TOPICS.autoChooser;
const PID = TOPICS.armPid;
const RAISE = TOPICS.raiseArm;
const ARM = TOPICS.arm;

/** What the robot publishes when it starts. Numbers are doubles unless they say otherwise. */
const START = {
  '/FMSInfo/.type': 'FMSInfo',
  '/FMSInfo/EventName': 'Practice',
  '/FMSInfo/MatchType': { type: 'int', value: 2 }, // 2 is a qualification match
  '/FMSInfo/MatchNumber': { type: 'int', value: 12 },
  '/FMSInfo/IsRedAlliance': false,
  '/FMSInfo/StationNumber': { type: 'int', value: 2 },
  '/FMSInfo/FMSControlData': { type: 'int', value: 0x01 | 0x10 | 0x20 }, // enabled, with the field and Driver Station connected

  [`${AUTO}/options`]: ['Do Nothing', 'Leave', 'Two Piece'],
  [`${AUTO}/default`]: 'Leave',
  [`${AUTO}/active`]: 'Leave',

  [`${PID}/p`]: 0.1,
  [`${PID}/i`]: 0,
  [`${PID}/d`]: 0,
  [`${PID}/setpoint`]: 0,

  [`${RAISE}/.name`]: 'Raise Arm',
  [`${RAISE}/running`]: false,

  [`${ARM}/.name`]: 'Arm',
  [`${ARM}/.hasDefault`]: true,
  [`${ARM}/.default`]: 'Hold',
  [`${ARM}/.hasCommand`]: true,

  '/Preferences/Arm/Raised Angle': 90,
  '/Preferences/Low Battery': 11.5,
  '/Preferences/Robot Name': 'Practice',
  '/Preferences/Slow Mode': false,

  '/CameraPublisher/Front/connected': true,
  '/CameraPublisher/Front/streams': [CAMERA_PICTURE],
};

/** Seconds between the robot's loops. */
const LOOP = 0.02;
/** How often it publishes, in loops: 10 times a second, which is as fast as anyone can read. */
const PUBLISH_EVERY = 5;
const MATCH_SECONDS = 135;

const clamp = (value: number, limit: number) => Math.min(Math.max(value, -limit), limit);

/** Runs the practice robot while the component that calls this is on the page. */
export function usePracticeRobot() {
  useEffect(() => {
    // What you change on the dashboard comes here too, and nothing leaves this page.
    const robot = useNt4Store.mock(START);
    const read = <T>(key: string) => robot.get<T>(key) as T;

    let loops = 0;
    let wasRunning = false;
    let angle = 0; // degrees
    let speed = 0; // degrees per second
    let lastError = 0;
    let totalError = 0;

    function loop() {
      loops += 1;
      const time = loops * LOOP;

      // Raise Arm moves the arm up while it runs. When it's canceled the arm goes back down.
      const running = read<boolean>(`${RAISE}/running`);
      const raisedAngle = read<number>('/Preferences/Arm/Raised Angle');
      if (running !== wasRunning) robot.set(`${PID}/setpoint`, running ? raisedAngle : 0);
      wasRunning = running;

      // The PID controller turns the error into a voltage for the motor.
      const error = read<number>(`${PID}/setpoint`) - angle;
      totalError = clamp(totalError + error * LOOP, 50);
      const errorRate = (error - lastError) / LOOP;
      lastError = error;
      const volts =
        read<number>(`${PID}/p`) * error + read<number>(`${PID}/i`) * totalError + read<number>(`${PID}/d`) * errorRate;
      const motor = clamp(volts, read<boolean>('/Preferences/Slow Mode') ? 4 : 12);

      // The motor turns the arm, gravity pulls it down, and friction slows it.
      speed += (motor * 15 - Math.cos((angle * Math.PI) / 180) * 4 - speed * 2) * LOOP;
      angle += speed * LOOP;

      if (loops % PUBLISH_EVERY !== 0) return;
      const battery = 12.6 - Math.abs(motor) * 0.12 + Math.sin(time) * 0.05;
      const batteryIsLow = battery < read<number>('/Preferences/Low Battery');
      robot.set({
        [`${PID}/measurement`]: angle,
        [`${PID}/error`]: error,
        [`${ARM}/.command`]: running ? 'Raise Arm' : 'Hold',
        [TOPICS.armRaised]: Math.abs(raisedAngle - angle) < 3,
        [TOPICS.batteryVoltage]: battery,
        [TOPICS.matchTime]: MATCH_SECONDS - (time % MATCH_SECONDS),
        // An empty list doesn't say what it's a list of, so these give their type.
        [`${TOPICS.alerts}/errors`]: { type: 'string[]', value: batteryIsLow ? ['The battery is low'] : [] },
        [`${TOPICS.alerts}/warnings`]: {
          type: 'string[]',
          value: Math.abs(error) > 10 ? ['The arm is far from its setpoint'] : [],
        },
        [`${TOPICS.alerts}/infos`]: [`Robot "${read<string>('/Preferences/Robot Name')}" started`],
        // The robot takes the routine you picked.
        [`${AUTO}/active`]: robot.get<string>(`${AUTO}/selected`) ?? 'Leave',
      });
    }
    const timer = setInterval(loop, LOOP * 1000);

    return () => {
      clearInterval(timer);
      robot.stop();
    };
  }, []);
}
