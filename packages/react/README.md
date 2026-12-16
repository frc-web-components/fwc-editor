# @frc-web-components/react

A NetworkTables 4 client and React hooks for building FRC robot dashboards. The FWC editor's starter template is built with it.

```sh
npm install @frc-web-components/react
```

It needs React 18 or later.

## Connecting

One NetworkTables connection is shared by the whole app. `useConnectionSettings` remembers whether to connect to a simulator or to a robot by team number, in `localStorage`. `addressFor` turns those settings into the address to connect to:

```tsx
import { useEffect } from 'react';
import { addressFor, useConnectionSettings, useNt4Store } from '@frc-web-components/react';

export function useRobotConnection() {
  const address = useConnectionSettings((s) => addressFor(s.mode, s.teamNumber));
  const connect = useNt4Store((s) => s.connect);
  useEffect(() => connect(address), [address, connect]);
}
```

`connect` takes `localhost`, a team number (connects to `10.TE.AM.2`) or any host name.

## Reading and writing topics

```tsx
import { useNTConnection, useNTValue } from '@frc-web-components/react';

export function Speed() {
  const { isConnected } = useNTConnection();
  const [speed = 0] = useNTValue<number>('/SmartDashboard/Speed');
  return <p>{isConnected ? speed.toFixed(1) : 'Not connected'}</p>;
}
```

`useNTValue` returns the topic's value and a function that publishes a new one.

| Export | What it does |
| --- | --- |
| `useNTValue(key, default?)` | A topic's value and a setter. |
| `useNTConnection()` | `isConnected`, `address`, `isMock`, `connect` and `disconnect`. |
| `useNTKeys()` | The names of every topic seen so far. |
| `useNTKeyExists(key)` | Whether a topic has been seen. |
| `useNTSubtree(key)`, `useNTTree(key)` | Every topic in a table, by its path or as a tree. |
| `useNt4Store` | The zustand store underneath: `topics` (value, type and timestamp by name), `isConnected`, `address`, `connect`, `disconnect` and `updateTopic`. Select from it for anything the hooks don't cover. |
| `useNt4Store.mock(topics)` | Fills the store with [mock data](#mock-data) in place of a robot's. |
| `useConnectionSettings`, `addressFor`, `parseTeamNumber` | Simulation or robot, and the team number, remembered between visits. |
| `NT4Provider`, `NT4_Client`, `StructDecoder`, `getRobotAddress` | The client the store is built on. |

`ProtoDecoder` decodes protobuf-encoded topics. It's in `@frc-web-components/react/proto`, so apps that don't import it don't load protobufjs.

## Mock data

`useNt4Store.mock()` fills the store with topics of your own, for building and testing components without a robot. Every hook reads them as if a robot had published them. What components publish changes them, and isn't sent anywhere.

```tsx
const robot = useNt4Store.mock({
  '/SmartDashboard/Speed': 3.2, // a double
  '/SmartDashboard/Auto Chooser/options': ['Leave', 'Two Piece'], // a string[]
  '/FMSInfo/MatchNumber': { type: 'int', value: 12 }, // any other type
});

robot.set('/SmartDashboard/Speed', 3.4); // publish a value, or several with robot.set({ ... })
robot.get<string>('/SmartDashboard/Auto Chooser/selected'); // what a component published
robot.stop(); // back to the robot
```

Until `stop()`, the store doesn't connect to a robot. `isMock` is `true`, `isConnected` is `true` and `address` is `"mock data"`. Asking it to `connect` takes effect once the mock stops. Called as the page starts, `mock()` keeps the store from ever looking for a robot.

## The simulator's WebSocket (HALSim WS)

A simulated robot can also serve the WPILib WebSocket protocol, with WPILib's `halsim_ws_server` extension. This package supports the WPILib 2027 (Systemcore) version of the protocol. Through it, a page sees the robot program's hardware, such as PWMs, solenoids, LED strips and CAN motor controllers. It can also drive the simulator's inputs, such as the driver station, joysticks, DIOs and encoders. The client is [`@frc-web-components/wpilib-ws`](../wpilib-ws/README.md). This package keeps it in a zustand store, `useWpilibWsStore`.

The store doesn't connect by itself, because the simulator's server takes one client at a time. Connect where the app needs it:

```tsx
import { useEffect } from 'react';
import { useWpilibWsConnection, useWpilibWsDevice, useWpilibWsValue } from '@frc-web-components/react';

export function SimPanel() {
  const { isConnected, connect, disconnect } = useWpilibWsConnection();
  useEffect(() => {
    connect(); // ws://localhost:3300/wpilibws; retries until the simulator is running
    return disconnect;
  }, [connect, disconnect]);

  const [ds, setDs] = useWpilibWsDevice('DriverStation');
  // A DigitalInput(0) in robot code reads the checkbox; a DigitalOutput(1) lights the light.
  const [limit, setLimit] = useWpilibWsValue('DIO', 0, '<>value');
  const [light] = useWpilibWsValue('DIO', 1, '<>value');

  if (!isConnected) return <p>Waiting for the simulator…</p>;
  return (
    <>
      <button onClick={() => setDs({ '>robotMode': 2, '>enabled': !ds?.['>enabled'], '>new_data': true })}>
        {ds?.['>enabled'] ? 'Disable' : 'Enable'}
      </button>
      <p>Light: {light ? 'on' : 'off'}</p>
      <label>
        <input type="checkbox" checked={limit ?? false} onChange={(e) => setLimit(e.target.checked)} /> Limit switch
      </label>
    </>
  );
}
```

Field names keep the protocol's direction prefix: `<` is set by the robot program, `>` is set by you, and `<>` goes both ways. The types list each device type's fields, so the editor completes them. The driver station only reads new values when a message has `'>new_data'`. `'>robotMode'` is 1 for autonomous, 2 for teleoperated and 3 for utility (test). A PWM device carries only the pulse width (`'<raw'`): a PWM motor controller's output, -1 to 1, is the SimDevice `PWMMotorController[<channel>]`'s `'<Throttle'`.

The device types are `AddressableLED`, `AI`, `CTREPCM`, `DIO`, `DriverStation`, `DutyCycle`, `Encoder`, `Gyro`, `HAL`, `Joystick`, `PWM`, `Solenoid`, `Systemcore` and `SimDevice`, and the CAN devices `CANMotor`, `CANEncoder`, `CANGyro`, `CANAccel`, `CANAIn`, `CANDIO` and `CANDutyCycle`. Any other type, such as a vendor's, still reaches the store, with untyped fields.

| Export | What it does |
| --- | --- |
| `useWpilibWsDevice(type, device?)` | A device's state and a function that sends fields of it. `device` is a port number, a device string such as `"ADXRS450[0]"`, a CAN device such as `"SparkMax[1]"`, a Solenoid's `"module,port"` (`solenoidDeviceId(0, 1)`), or left out for `DriverStation` and `Systemcore`. |
| `useWpilibWsValue(type, device, field)` | One field and a function that sends it. Re-renders only when that field changes. |
| `useWpilibWsDevices(type)` | Every device of a type seen so far, by device. |
| `useWpilibWsConnection()` | `isConnected`, `isStarted`, `hostname`, `port`, `connect({ hostname?, port?, uri? })` and `disconnect`. |
| `useWpilibWsStore` | The zustand store underneath: `devices` (type → device → state), the connection state, `connect`, `disconnect`, `update(type, device, payload)` and `client`. |
| `WPILibWSClient`, `isMessageOfType`, `namedDeviceId`, `simDeviceId`, `solenoidDeviceId` and the payload types | From `@frc-web-components/wpilib-ws`. |

The editor's Simulation Basics template is a first look at this for beginners, and its Simulator Dashboard template a full example.

Each device's state is every field received or sent so far, merged, since messages carry only what changed. Sent fields are merged too, so `'>enabled'` reads back what you sent. The devices are cleared each time a connection opens, and the simulator then sends their current state. Messages from the simulator are written to the store at most once a frame; what you send is written right away.

## Hooks for components of your own

These hooks read what WPILib's classes publish, and give you plain values and functions to build a component around. They draw nothing themselves:

```tsx
import { useSendableChooser } from '@frc-web-components/react/hooks';

export function AutoPicker() {
  const auto = useSendableChooser('/SmartDashboard/Auto Chooser');
  if (!auto.exists) return <p>No chooser</p>;
  return (
    <div>
      {auto.options.map((option) => (
        <button key={option} aria-pressed={option === auto.selected} onClick={() => auto.setSelected(option)}>
          {option}
        </button>
      ))}
      {auto.active !== auto.selected && <p>The robot is still using {auto.active}</p>}
    </div>
  );
}
```

| Hook | Reads | Gives |
| --- | --- | --- |
| `useSendableChooser(key)` | a `SendableChooser`, or a 2027 `Selectable` | `options`, `selected`, `active`, `default`, `setSelected` |
| `usePreferences()`, `usePreference(name)` | the robot's `Preferences` | every preference by name and `setPreference`, or one and its setter |
| `usePidController(key)`, `useProfiledPidController(key)` | a `PIDController` or `ProfiledPIDController` | the gains, setpoint or goal, measurement and error, and `setValues` |
| `useTunable(key)` | a 2027 tunable | its value and a setter, like `useNTValue` |
| `useScheduler(topic?)` | the commands v3 scheduler | the running commands. `commandTree` and `mechanismUses` arrange them |
| `useCommand(key)`, `useSubsystem(key)`, `useCommandScheduler(key)` | commands v2 | whether a command is running and `setRunning`; a subsystem's commands; the running commands and `cancel` |
| `useDriverStation()` | what WPILib publishes about the match | `enabled`, `mode`, `alliance`, `station`, `matchNumber`, `gameData` and more |
| `useAlerts(key?)` | a group of 2026's `Alert` | `errors`, `warnings`, `infos` |
| `usePowerDistribution(key)` | a PDP or PDH | `voltage`, `totalCurrent`, `currents` |
| `useField2d(key)` | a `Field2d` | `robot`, `objects`, `setRobot`, `setObject` |
| `usePose2d(key)`, `usePoses2d(key)`, `usePose3d(key)`, `usePoses3d(key)` | poses, as structs, struct arrays or numbers | `Pose2d` or `Pose3d` structs |
| `useField3dPoses(key)` | the same topics | poses for `Field3dObject` |
| `useMechanism2d(key)` | a `Mechanism2d` | `dims`, `backgroundColor`, `roots` |
| `useSwerveDrive(table)` | swerve telemetry from YAMS and YAGSL | module states, heading, speeds |
| `useDifferentialDrive(key)`, `useMecanumDrive(key)` | a drive class | each motor's output, from -1 to 1 |
| `useCameras()`, `useCamera(name)`, `useCameraStream(name)` | `CameraServer`'s cameras | their names, modes and stream URLs, or a live picture |
| `useMjpgStream(urls)` | any MJPEG stream | a live picture from the first URL that connects |
| `useNTTables(type?)` | every table's type | the keys of the tables of a type, such as every `"Field2d"` |

They read what both WPILib 2026 and 2027 publish. Which key to use depends on how the robot code publishes the object:

| | Read only | Can also be changed |
| --- | --- | --- |
| WPILib 2026 | | `SmartDashboard.putData("Arm PID", pid)`: `/SmartDashboard/Arm PID` |
| WPILib 2027 | `Telemetry.log("Arm PID", pid)`: `/Telemetry/Arm PID` | `Tunables.publish("Arm PID", pid)`: `/Tunables/Arm PID` |

Every hook is exported from `@frc-web-components/react`, and also from `@frc-web-components/react/hooks`, which has the hooks and stores without the components. The fields of the structs WPILib publishes are exported as types, such as `Pose3d`, `ChassisVelocities` and `HolonomicSample`, for use with `useNTValue`.

For a camera, put `containerRef` on an empty element, or draw `image` on a canvas of your own:

```tsx
import { useCameraStream } from '@frc-web-components/react/hooks';

export function FrontCamera() {
  const front = useCameraStream('Front');
  return (
    <div>
      <div ref={front.containerRef} style={{ width: 320, height: 240 }} />
      {!front.isConnected && <p>No picture</p>}
    </div>
  );
}
```

## Components

The package also has dashboard components, written in React. Each one takes its data as props, so you bind it to NetworkTables with `useNTValue` or another hook:

```tsx
import { Gyro, useNTValue } from '@frc-web-components/react';

export function Heading() {
  const [heading = 0] = useNTValue<number>('/SmartDashboard/Heading');
  return <Gyro value={heading} precision={1} style={{ width: 240, height: 240 }} />;
}
```

The components are the ones that are hard to draw. Choosers, PID tuning, preferences, alerts, commands and match info are a [hook](#hooks-for-components-of-your-own) and a little markup instead: the editor's Custom Components template has one of each to copy. (Up to 3.0.0-alpha.2 they were components, such as `SendableChooser` and `NetworkAlerts`.) For text, sliders, switches, toggle buttons, checkboxes and tables, use a library such as [MUI](https://mui.com/material-ui/), as the editor's templates do. For charts, use a chart library such as [MUI X Charts](https://mui.com/x/react-charts/): the editor's Charts template shows how to keep a history of live values for one to draw.

| Kind | Components |
| --- | --- |
| Readouts | `NumberBar`, `Gyro` |
| Commands v3 | `MechanismStatus`, `CommandTimeline`, `CommandTree` (see [Commands v3](#commands-v3)) |
| Drawings | `DifferentialDrivebase`, `MecanumDrivebase`, `SwerveDrivebase`, `Mechanism2d` |
| 2D field | `Field`, with `FieldRobot`, `FieldPath` and `FieldElement` inside, and objects of your own made with `useFieldObject` (see [2D field](#2d-field)). |
| Canvas | `Canvas`, with `CanvasGroup`, `CanvasRect`, `CanvasCircle`, `CanvasNGon`, `CanvasLine`, `CanvasText` and `CanvasMjpgStream` inside. `useCanvasDraw` draws your own shapes. |

The hooks for drivetrains and mechanisms return what the matching component takes, so spread the result into it: `<Mechanism2d {...useMechanism2d(key)} />`. `useSwerveDrive(table)` does the same for `SwerveDrivebase`. It reads the swerve drive telemetry that YAMS and YAGSL 2027 publish, and Elastic reads, under `/Mechanisms/<drive name>`: struct module states (`states/current`, `states/desired`), the `rotation`, `maxModuleVelocity` and the robot-relative `chassis/current`. `SwerveDrivebase`'s props are those structs (`SwerveModuleState[]`, `Rotation2d`, `ChassisSpeeds`, `Translation2d[]`, exported as types with `Pose2d`), so each topic can also be bound to its prop on its own. It also reads YAGSL's older `/SmartDashboard/swerve` table and a `SwerveDrive` sendable with `Front Left Angle`, `Front Left Velocity` and so on.

The components put their own styles in the page, so there's no stylesheet to import. Their colors come from `--frc-*` CSS variables, such as `--frc-bar-foreground`, which you can set on any parent to theme them.

### Commands v3

These show what a robot using WPILib 2027's commands v3 framework is doing, from its scheduler's telemetry. A robot program logs the scheduler with Epilogue, by keeping it in a field of its `@Logged` robot class, or with `Telemetry.log("Scheduler", Scheduler.getDefault())` in `robotPeriodic`. The NetworkTables client decodes the resulting `proto:wpi.proto.ProtobufScheduler` topic, at `/Telemetry/Robot/scheduler` or `/Telemetry/Scheduler`, into a `ProtobufScheduler`: the running commands, each with its id, the id of the command that started it, its name, priority and required mechanisms, and how long it took to run.

```tsx
import { CommandTimeline, CommandTree, MechanismStatus, useScheduler } from '@frc-web-components/react';

export function Commands() {
  const scheduler = useScheduler(); // or useScheduler('/Telemetry/Robot/scheduler')
  return (
    <>
      <MechanismStatus scheduler={scheduler} mechanisms={['Drive', 'Intake', 'Shooter']} />
      <CommandTimeline scheduler={scheduler} viewTime={10} />
      <CommandTree scheduler={scheduler} hideDefaultCommands />
    </>
  );
}
```

`useScheduler()` without a topic reads the first topic of that type, wherever it is. `MechanismStatus` shows the command driving each mechanism, and the command at the top of the group it's in. `CommandTimeline` records which command each mechanism ran, from when it mounts, and scrolls through the last `viewTime` seconds. `CommandTree` lists the running commands with the commands each started inside it. `commandTree(commands)` and `mechanismUses(scheduler)` do the same arranging for components of your own.

The scheduler only reports commands that are still running when it's logged, so a command that starts and finishes within one loop never shows up. The editor's Commands template runs a practice scheduler in the page, so the components can be tried without a robot.

### 2D field

`Field` draws a game's field image, with the objects inside it on top, in the order they're written. Positions are in the Field's `unit` (meters by default) from the `origin` alliance's wall, and rotations in its `rotationUnit`.

```tsx
import { Field, FieldPath, FieldRobot, useNTValue } from '@frc-web-components/react';

export function FieldView() {
  const [pose = [0, 0, 0]] = useNTValue<number[]>('/SmartDashboard/Field/Robot');
  return (
    <Field game="Rebuilt" unit="m" rotationUnit="deg" onFieldClick={(e) => console.log(e.x, e.y, e.objects)}>
      <FieldPath poses={[[2, 4, 0], [5, 5, 0], [8, 3, 0]]} id="route" />
      <FieldRobot pose={pose} id="robot" onClick={() => console.log('robot clicked')} />
    </Field>
  );
}
```

**Events.** The Field's `onFieldClick`, `onFieldDoubleClick`, `onFieldContextMenu`, `onFieldPointerDown`, `onFieldPointerMove`, `onFieldPointerUp` and `onFieldPointerLeave` get a `FieldPointerEvent`:

| Field | What it is |
| --- | --- |
| `x`, `y` | Where the pointer is, in the Field's `unit`. `feet` and `meters` have it in those units. |
| `inField` | Whether it's on the field rather than the image's border. |
| `objects` | The objects under the pointer, topmost first, as `{ id, data }`: the `id` and `data` props they were given. Empty over bare field. |
| `nativeEvent` | The browser's event, for the button and modifier keys. |

The objects get their own `onClick`, `onDoubleClick`, `onContextMenu`, `onPointerEnter` and `onPointerLeave`, and become draggable with `onDragStart`, `onDrag` and `onDragEnd`. A drag event adds `start`, where the pointer was pressed, and `delta`, how far it moved since the last one, so `onDrag={(e) => move(e.delta)}` follows the pointer. The topmost object's handler runs first, then the Field's; a press that turns into a drag isn't also a click. `cursor` sets the pointer's look over an object. Positions come out right however the Field is cropped, turned with `rotation` or measured from the red wall.

**Objects of your own.** `useFieldObject` makes a component a field object. Its `draw` runs on every frame with the canvas and conversions between field units and canvas pixels; its `hitTest` says whether a point is on the object, which is what lets it be clicked and dragged:

```tsx
import { useFieldObject } from '@frc-web-components/react';

function Target({ x, y, onMove }: { x: number; y: number; onMove: (dx: number, dy: number) => void }) {
  useFieldObject({
    id: 'target',
    draw: ({ ctx, xToPx, yToPx, pixelRatio }) => {
      ctx.arc(xToPx(x), yToPx(y), 10 * pixelRatio, 0, Math.PI * 2);
      ctx.fillStyle = 'orange';
      ctx.fill();
    },
    hitTest: (p, field) => Math.hypot(p.x - x, p.y - y) <= field.pxToLength(10 * field.pixelRatio),
    onDrag: ({ delta }) => onMove(delta.x, delta.y),
  });
  return null;
}
```

Canvas pixels are device pixels, so multiply sizes meant in CSS pixels by `pixelRatio`. `pointInRotatedRect`, `pointInPolygon` and `distanceToPolyline` help write hit tests. `useFieldDraw(draw)` is the short form for objects that are only drawn.

**React content on the field.** `FieldElement` puts any React content, such as a label, a chip or a card with buttons, at a point on the field and keeps it there as the field is resized or turned. It stays upright unless it's given a `rotation`. `anchor` picks which of its points sits on `x` and `y`, and `offset` moves it some pixels from there. Its own controls work as usual, and field events list it in `objects`; with `interactive={false}` it lets the pointer through instead.

The editor's Field Basics template is a first look at the Field for beginners, and its Field Planner template a worked example of all of these.

### 3D field

`Field3d` (with `Field3dObject`, `Field3dUrdf` and `Field3dPoseVisualizer` inside) and the `Urdf` viewer are in `@frc-web-components/react/field3d`. They're in a separate entry point so that apps that don't use them don't load three.js. three.js and the URDF loader are optional peer dependencies, so install them to use it:

```sh
npm install three urdf-loader @types/three
```

`useField3dGroup` adds your own three.js objects to the field.

### Assets

The components load their images and models from the app's own folder rather than from the internet, so they work offline. Serve these from your app's public folder:

| Path | Used by |
| --- | --- |
| `field-images/` | `Field`'s field images (the starter template already has them) |
| `no-camera-stream.jpg` | `CanvasMjpgStream`, shown until a stream connects. Its `waitImage` prop changes the path. |
| `3d-models/` | `Field3d`'s field and robot models. The `assetPathPrefix` prop changes the folder. |

## License

MIT
