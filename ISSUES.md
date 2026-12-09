# Known issues

Open problems found while building the FRC dashboard template (`template/`). They're grouped by where the fix belongs.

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
`/FMSInfo` (published by WPILib's `DriverStation`) and `/SmartDashboard/Alerts` (WPILib's `Alert`) are standard. The heading, battery voltage, match time, auto chooser name and the three indicators in [topics.ts](template/src/dashboard/topics.ts) are examples. Teams have to match them to their robot code.

## `@frc-web-components/react` and `@frc-web-components/fwc`

### React peer range excludes React 19
`@frc-web-components/react@2.1.3` declares a peer dependency on `react` and `react-dom` `^18.3.1`, so `npm install` fails with React 19. The template uses React 18.3.1 for this reason. The components are `@lit/react` wrappers, and `@lit/react` supports React 19, so widening the range to `^18.3.1 || ^19` should be enough. Once that's published, the template can move back to React 19.

### Main entry pulls in three.js and the whole fwc library
- Importing from `@frc-web-components/react` loads every component, including `Field3d`, which brings in three.js.
- `BasicFmsInfo` and `Mechanism2d` import the root of `@frc-web-components/fwc` (`FrcDashboard`, `dashboardElementConfigs`), which pulls in the whole library.

The template avoids both: it imports each component from its own path (`@frc-web-components/react/components/Gyro`) and builds the FMS panel with MUI. If `BasicFmsInfo` imported only what it needs, it could be used directly.

### `Field` images aren't shipped
`Field` loads its background from relative URLs such as `./field-images/2026-field.jpg`, and neither package includes those files. Every app has to copy the images into its own `public/field-images/`, and the template does this. In the editor's preview, those relative URLs only work because the preview runtime maps them to the project's `public/` files.

The image can't be passed in either. `Field` has no `image` property, and its list of games isn't exported, so there's no way to use a custom or newer field image. Shipping the images as package assets and adding an `image` property would remove the copying and allow custom fields.

### three.js version conflict
`@frc-web-components/fwc@3.2.1` depends on `three@^0.151.3`, but its dependency `urdf-loader@0.12.7` declares a peer on `three@>=0.152.0`. The editor's installer warns (`Conflicting versions of three`) and keeps 0.151.3, and the offline registry carries both 0.151.3 and 0.187.0. The dashboard doesn't bundle three.js, so it isn't affected. Raising fwc's three range to `>=0.152` would fix it.

### `npm audit` warnings from `js-beautify`
`npm audit` in `template/` reports 6 moderate vulnerabilities. All of them come through `@frc-web-components/fwc` → `js-beautify` → `glob` / `editorconfig` → `minimatch` (a denial of service in `minimatch` and an AbortSignal bypass in `glob`). These are Node file-system tools that never run in the dashboard, and `js-beautify` isn't in its bundle. The fix npm suggests (downgrading to `@frc-web-components/react@0.8.3`) isn't a real option. Updating `js-beautify` in fwc, or moving it to a dev or optional dependency if it's only used for editing, would clear the warnings.

## Editor

### Offline registry size
Adding the dashboard's packages grew `public/registry/` from about 3 MB to 24 MB (218 tarballs). Most of that is there only because `@frc-web-components/fwc` is a required peer of `@frc-web-components/react`: three.js (5.8 MB and 4.6 MB), d3, and `js-beautify` with its dependencies. The dashboard uses none of them, but the editor's installer has to resolve and extract them for every new project. Making fwc an optional peer of `@frc-web-components/react`, or splitting its heavy components out, would shrink both the registry and install time.
