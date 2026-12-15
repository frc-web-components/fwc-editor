import { useEffect } from 'react';
import { useNt4Store } from '@frc-web-components/react';
import { TOPICS } from '../topics';
import { CAMERA_PICTURE } from './camera';

// The practice robot: an arm, moved by a PID controller. It stands in for robot code, so
// you don't need to understand this file to make components.
//
// The hooks read NetworkTables data from useNt4Store. With a real robot, the NetworkTables
// connection fills it in. Here this file does, with the topics WPILib 2026 would publish.

const AUTO = TOPICS.autoChooser;
const PID = TOPICS.armPid;
const RAISE = TOPICS.raiseArm;
const ARM = TOPICS.arm;

/** Topics to publish: each one's type and value, by its key. */
type Values = Record<string, [type: string, value: unknown]>;

/** What the robot publishes when it starts. */
const START: Values = {
  '/FMSInfo/.type': ['string', 'FMSInfo'],
  '/FMSInfo/EventName': ['string', 'Practice'],
  '/FMSInfo/MatchType': ['int', 2], // 2 is a qualification match
  '/FMSInfo/MatchNumber': ['int', 12],
  '/FMSInfo/IsRedAlliance': ['boolean', false],
  '/FMSInfo/StationNumber': ['int', 2],
  '/FMSInfo/FMSControlData': ['int', 0x01 | 0x10 | 0x20], // enabled, with the field and Driver Station connected

  [`${AUTO}/options`]: ['string[]', ['Do Nothing', 'Leave', 'Two Piece']],
  [`${AUTO}/default`]: ['string', 'Leave'],
  [`${AUTO}/active`]: ['string', 'Leave'],

  [`${PID}/p`]: ['double', 0.1],
  [`${PID}/i`]: ['double', 0],
  [`${PID}/d`]: ['double', 0],
  [`${PID}/setpoint`]: ['double', 0],

  [`${RAISE}/.name`]: ['string', 'Raise Arm'],
  [`${RAISE}/running`]: ['boolean', false],

  [`${ARM}/.name`]: ['string', 'Arm'],
  [`${ARM}/.hasDefault`]: ['boolean', true],
  [`${ARM}/.default`]: ['string', 'Hold'],
  [`${ARM}/.hasCommand`]: ['boolean', true],

  '/Preferences/Arm/Raised Angle': ['double', 90],
  '/Preferences/Low Battery': ['double', 11.5],
  '/Preferences/Robot Name': ['string', 'Practice'],
  '/Preferences/Slow Mode': ['boolean', false],

  '/CameraPublisher/Front/connected': ['boolean', true],
  '/CameraPublisher/Front/streams': ['string[]', [CAMERA_PICTURE]],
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
    const { updateTopic, disconnect } = useNt4Store.getState();

    const read = <T>(key: string) => useNt4Store.getState().topics[key]?.value as T;
    const publish = (values: Values) => {
      const changed = Object.entries(values).map(([key, [type, value]]) => [key, { type, value }]);
      useNt4Store.setState(({ topics }) => ({ topics: { ...topics, ...Object.fromEntries(changed) } }));
    };

    // Stop looking for a real robot. The hooks send what you change on the dashboard with
    // updateTopic, so replace that too, and nothing leaves this page.
    disconnect();
    useNt4Store.setState({ topics: {}, updateTopic: (key, value, type) => publish({ [key]: [type, value] }) });
    publish(START);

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
      if (running !== wasRunning) publish({ [`${PID}/setpoint`]: ['double', running ? raisedAngle : 0] });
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
      publish({
        [`${PID}/measurement`]: ['double', angle],
        [`${PID}/error`]: ['double', error],
        [`${ARM}/.command`]: ['string', running ? 'Raise Arm' : 'Hold'],
        [TOPICS.armRaised]: ['boolean', Math.abs(raisedAngle - angle) < 3],
        [TOPICS.batteryVoltage]: ['double', battery],
        [TOPICS.matchTime]: ['double', MATCH_SECONDS - (time % MATCH_SECONDS)],
        [`${TOPICS.alerts}/errors`]: ['string[]', batteryIsLow ? ['The battery is low'] : []],
        [`${TOPICS.alerts}/warnings`]: ['string[]', Math.abs(error) > 10 ? ['The arm is far from its setpoint'] : []],
        [`${TOPICS.alerts}/infos`]: ['string[]', [`Robot "${read<string>('/Preferences/Robot Name')}" started`]],
        // The robot takes the routine you picked.
        [`${AUTO}/active`]: ['string', read<string | undefined>(`${AUTO}/selected`) ?? 'Leave'],
      });
    }
    const timer = setInterval(loop, LOOP * 1000);

    return () => {
      clearInterval(timer);
      useNt4Store.setState({ topics: {}, updateTopic });
    };
  }, []);
}
