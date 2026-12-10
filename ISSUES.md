# Known issues

Open problems found while building the FRC dashboard template (`templates/dashboard/`). They're grouped by where the fix belongs.

## NT4 client (`packages/robot-react/src/`)

### `disconnect()` breaks the provider
`useNt4Store().disconnect()` calls `SourceProvider.disconnect()` ([SourceProvider.ts:232](packages/robot-react/src/nt4/SourceProvider.ts#L232)), which only clears the update interval.

- The WebSocket stays open and the client keeps reconnecting.
- With the interval gone, queued updates are never sent to the store. `update()` only sends them right away when there is no interval, and the interval ID is still set. So the dashboard stops updating for good.
- `NT4Provider.connect()` returns early when the address hasn't changed, so you can't reconnect to the same address afterwards.

The dashboard never calls `disconnect()`: Robot mode can't be selected until a team number is set, so there's always an address to connect to. To fix it, override `disconnect()` in `NT4Provider` to call `this.#nt4.disconnect()`, reset `#address`, and keep the update interval running.

### Server probe needs checking in a real browser
Before opening the WebSocket, `NT4_Client.connectOnAlive()` ([NT4.ts](packages/robot-react/src/nt4/client/NT4.ts)) fetches `http://<server>:5810`. A dashboard page is on another origin than the NT server. In CORS mode that request fails unless the server sends CORS headers, and the client would then retry forever and never connect. The probe now uses `mode: 'no-cors'` and counts any response, opaque ones included, as "server is up".

The tests ran in Node, which doesn't enforce CORS, so this is unverified. Check it against a WPILib simulator (`localhost`) and a real robot from a browser, both on the Vite dev server and in the editor's preview. The published `@frc-web-components/fwc` client skips the probe and opens the WebSocket directly. That's the fallback if `no-cors` doesn't work.

### Connects to localhost before the saved settings are applied
`NT4Provider`'s constructor calls `this.connect('localhost')` ([NT4Provider.ts:31](packages/robot-react/src/nt4/NT4Provider.ts#L31)) when `useNt4Store` is first imported. When the saved mode is Robot, the dashboard starts connecting to `localhost`, then switches to the robot once `useRobotConnection` runs. It's harmless but wasteful. One fix is to drop the constructor's connect and let the app choose the first address.

### Placeholder NetworkTables keys
`/FMSInfo` (published by WPILib's `DriverStation`) and `/SmartDashboard/Alerts` (WPILib's `Alert`) are standard. The heading, battery voltage, match time, auto chooser name and the three indicators in [topics.ts](templates/dashboard/src/dashboard/topics.ts) are examples. Teams have to match them to their robot code.

## Components (`packages/robot-react/src/components/`, `src/field3d/`)

### Images and models aren't shipped
The components load their assets from URLs relative to the page, and the package includes none of them:

- `Field` loads `./field-images/<image>`. Each template has its own copy of the images in `public/field-images/`. A custom or newer field can be passed with the `fieldConfigs` prop.
- `CanvasMjpgStream` shows `./no-camera-stream.jpg` until a stream connects. The template doesn't have that file, so the image is broken until a stream connects.
- `Field3d` loads its field and robot models from `./3d-models/`. The template doesn't have them, so `Field3d` shows an empty scene.

In the editor's preview, those relative URLs only work because the preview runtime maps them to the project's `public/` files. Shipping the images as package assets would remove the copying. The 3D models are large (several MB each), so they may be better left for projects to add.

### Not checked against a real camera or real models
The test page rendered every component and exercised each control, but `CanvasMjpgStream` wasn't run against a real MJPEG stream, and `Field3d` wasn't run with the 3D model files in place.

## Template (`templates/dashboard/`)

### Still on React 18
The template used React 18 because version 2 of `@frc-web-components/react`, which wrapped the web components, declared a `^18.3.1` peer. Version 3, the package in this repository, works with React 18 or later, so the template could move to React 19.
