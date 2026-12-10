# @frc-web-components/robot-react

A NetworkTables 4 client and React hooks for building FRC robot dashboards. The FWC editor's starter template is built with it.

```sh
npm install @frc-web-components/robot-react
```

It needs React 18 or later.

## Connecting

One NetworkTables connection is shared by the whole app. `useConnectionSettings` remembers whether to connect to a simulator or to a robot by team number, in `localStorage`. `addressFor` turns those settings into the address to connect to:

```tsx
import { useEffect } from 'react';
import { addressFor, useConnectionSettings, useNt4Store } from '@frc-web-components/robot-react';

export function useRobotConnection() {
  const address = useConnectionSettings((s) => addressFor(s.mode, s.teamNumber));
  const connect = useNt4Store((s) => s.connect);
  useEffect(() => connect(address), [address, connect]);
}
```

`connect` takes `localhost`, a team number (connects to `10.TE.AM.2`) or any host name.

## Reading and writing topics

```tsx
import { useNTConnection, useNTValue } from '@frc-web-components/robot-react';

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
| `useNTConnection()` | `isConnected`, `address`, `connect` and `disconnect`. |
| `useNTKeys()` | The names of every topic seen so far. |
| `useNTKeyExists(key)` | Whether a topic has been seen. |
| `useNt4Store` | The zustand store underneath: `topics` (value, type and timestamp by name), `isConnected`, `address`, `connect`, `disconnect` and `updateTopic`. Select from it for anything the hooks don't cover. |
| `useConnectionSettings`, `addressFor`, `parseTeamNumber` | Simulation or robot, and the team number, remembered between visits. |
| `NT4Provider`, `NT4_Client`, `StructDecoder`, `getRobotAddress` | The client the store is built on. |

`ProtoDecoder` decodes protobuf-encoded topics. It's in `@frc-web-components/robot-react/proto`, so apps that don't import it don't load protobufjs.

## Components

The package also has dashboard components, written in React. Each one takes its data as props, so you bind it to NetworkTables with `useNTValue`, and reports edits through callbacks such as `onChange` and `onToggle`:

```tsx
import { NumberSlider, useNTValue } from '@frc-web-components/robot-react';

export function ArmSetpoint() {
  const [setpoint = 0, setSetpoint] = useNTValue<number>('/SmartDashboard/Arm Setpoint');
  return <NumberSlider value={setpoint} min={0} max={90} onChange={setSetpoint} />;
}
```

| Kind | Components |
| --- | --- |
| Readouts | `BooleanBox`, `NumberBar`, `VoltageView`, `Accelerometer`, `ThreeAxisAccelerometer`, `Bar`, `Axis`, `Gauge`, `Gyro`, `Encoder`, `Label`, `NumberLabel`, `Icon`, `Pdp`, `KeyValueTable`, `BasicFmsInfo`, `NetworkAlerts`, `Logger` |
| Controls | `NumberSlider`, `ToggleButton`, `ToggleSwitch`, `ToggleGroup`, `Relay`, `CheckboxGroup`, `SendableChooser`, `Preferences`, `PidController`, `ProfiledPidController`, `PidCommand`, `RobotCommand`, `RobotSubsystem`, `ScoringGrid` |
| Drawings | `DifferentialDrivebase`, `MecanumDrivebase`, `SwerveDrivebase`, `Mechanism2d`, `LineChart` (with `LineChartData`, `LineChartAxis` and `LineChartLegend` inside) |
| 2D field | `Field`, with `FieldRobot`, `FieldPath` and `FieldElement` inside, and objects of your own made with `useFieldObject` (see [2D field](#2d-field)). |
| Canvas | `Canvas`, with `CanvasGroup`, `CanvasRect`, `CanvasCircle`, `CanvasNGon`, `CanvasLine`, `CanvasText` and `CanvasMjpgStream` inside. `useCanvasDraw` draws your own shapes. |

`useFmsInfo(key)` and `useMechanism2dRoots(key)` read WPILib's `FMSInfo` and `Mechanism2d` tables into the props those components take. `useNTSubtree(key)` reads any table as a tree.

The components put their own styles in the page, so there's no stylesheet to import. Their colors come from `--frc-*` CSS variables, such as `--frc-bar-foreground`, which you can set on any parent to theme them.

### 2D field

`Field` draws a game's field image, with the objects inside it on top, in the order they're written. Positions are in the Field's `unit` (meters by default) from the `origin` alliance's wall, and rotations in its `rotationUnit`.

```tsx
import { Field, FieldPath, FieldRobot, useNTValue } from '@frc-web-components/robot-react';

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
import { useFieldObject } from '@frc-web-components/robot-react';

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

`Field3d` (with `Field3dObject`, `Field3dUrdf` and `Field3dPoseVisualizer` inside) and the `Urdf` viewer are in `@frc-web-components/robot-react/field3d`. They're in a separate entry point so that apps that don't use them don't load three.js. three.js and the URDF loader are optional peer dependencies, so install them to use it:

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
