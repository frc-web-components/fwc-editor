# FWC Editor

A browser-based React + TypeScript editor that runs as a static site served over **plain HTTP** with **no backend** and **no internet access**. It also comes as a desktop app, built with Electron, for what a browser can't do (see [Web and desktop apps](#web-and-desktop-apps)).

- Monaco editor with TypeScript IntelliSense; types come from the installed packages. Go to Definition (F12 or Ctrl+click) opens the file it leads to, and a package's types open read-only.
- Ctrl+S saves, rebuilds with esbuild-wasm, and reloads the preview beside the editor.
- An npm package manager in the browser. It installs from an offline registry bundled into the site, from `.tgz` files you import, and, if you turn it on, from registry.npmjs.org.
- A title bar with the **File** menu (and **View** in the desktop app, and **Help**) and a tab for each open project. A tab shows a dot while its project has unsaved changes; closing it asks whether to save them. Switching tabs keeps each project's unsaved changes and open files.
- **File → Export Site (.zip)** gives a zip with `index.html` and its static assets. The page works from any web server and also opens from `file://`.
- **File → Export Project (.zip)** / **Import Project (.zip)**: a source zip laid out like a Vite app that runs on its own with `npm install` then `npm run dev` or `npm run build`. Export adds the template's `scripts`, build tooling (vite, `@vitejs/plugin-react`, typescript), `vite.config.ts` and `.gitignore` wherever the project has none. The `package-lock.json` pins what the editor installed; `npm install` adds the tooling to it, so use `npm install` rather than `npm ci` the first time. In the web app, Import removes the tooling again, since the editor can't install it.
- **File → New Project** starts a project from one of the starter templates. The web app keeps projects in IndexedDB in each user's browser. The desktop app keeps each one in a folder on disk, as a Vite project (see [Projects on disk](#projects-on-disk-desktop-app)).

## Repository layout

| Folder | What it is |
| --- | --- |
| `packages/editor/` | The editor (`fwc-editor`), as a library: `mountEditor()` and the Vite plugin the apps build it with. |
| `apps/web/` | The editor as a static site (`fwc-editor-web`). |
| `apps/electron/` | The editor as a desktop app (`fwc-editor-electron`). |
| `packages/react/` | [`@frc-web-components/react`](packages/react/README.md): the NT4 client, the NetworkTables store, the React hooks and the dashboard components that dashboards are built with. |
| `packages/wpilib-ws/` | [`@frc-web-components/wpilib-ws`](packages/wpilib-ws/README.md): a browser client for the simulator's WPILib 2027 WebSocket protocol (HALSim WS). `@frc-web-components/react` depends on it and wraps it in a store and hooks. |
| `templates/` | The starter projects, one folder each, listed under [Starter templates](#starter-templates). They depend on `@frc-web-components/react`. |
| `docs/` | The [documentation site](docs/README.md): how to use the editor and how to build dashboards, with screenshots and recordings of the real apps. Its own npm project: `npm run docs` starts it, after `npm --prefix docs install`. Its live examples run `packages/react` from its source. |

`packages/wpilib-ws`, `packages/react`, the templates and the apps are npm workspaces, so the templates use the packages from this repository. The templates use React 18. The editor uses React 19, so it has its own `node_modules` and `package-lock.json` instead of being a workspace: with one shared, hoisted `node_modules`, packages used by the templates would load the editor's React. `npm install` at the root installs both. The apps link to the editor (`"fwc-editor": "file:../../packages/editor"`) and don't import React themselves; the editor's Vite plugin points `react` and `react-dom` at the editor's own copy.

## Build and deploy

```sh
npm install
npm run registry   # needs internet: packs @frc-web-components/react and downloads the offline packages into packages/editor/public/registry/
npm run build      # builds @frc-web-components/react, the templates and both apps; the site is in apps/web/dist/
```

Copy `apps/web/dist/` to any static file server. Any sub-path works and no rewrite rules are needed. The server only has to serve files; the `.wasm` MIME type doesn't matter.
`npm run dev` starts a dev server, and `npm run preview -w fwc-editor-web` serves the built `dist/` on your LAN.

## Choosing the offline packages

Edit `packages/editor/registry.config.json`, then run `npm run registry` on a machine with internet. Each entry in `packages` is `name` or `name@range`. Each entry in `local` is a package folder in this repository, such as `../react`: the script packs it with `npm pack`, whose `prepack` script builds it, and uses it in place of the package of that name on npm. The script adds:

- every dependency and required peer dependency,
- the matching `@types/*` package for packages that ship no `.d.ts` (when `autoTypes` is on).

It verifies tarball integrity and is incremental. Ship the resulting `packages/editor/public/registry/` inside the site. It is gitignored because it is generated. The apps' `vite build` copies it into their `dist/`, so run the build again after the registry.

Users can also add packages without rebuilding the site. In **Packages → Import .tgz files…**, pick the files from `npm pack <name>` (or downloaded from the registry). They're stored in that browser's IndexedDB. Import the package's dependencies too.

## Web and desktop apps

The editor is a library that two apps mount:

- `apps/web/` is the static site described above.
- `apps/electron/` is a desktop app. `npm run dev:electron` opens it on Vite's dev server; restart it after changing `src/main` or `src/preload`. `npm run build -w fwc-editor-electron` builds it, then `npm start -w fwc-editor-electron` runs the build. Electron downloads its binary the first time it runs, not at `npm install`.

### Releasing the desktop app

Pushing a version tag builds the installers and publishes them as a [GitHub release](https://github.com/frc-web-components/fwc-editor/releases):

```sh
git tag v0.2.0
git push origin v0.2.0
```

`.github/workflows/release-desktop.yml` builds the app once on Linux, then packages it with electron-builder (`apps/electron/electron-builder.yml`) on Windows (NSIS installer), macOS (DMG for Apple silicon and Intel) and Linux (AppImage). The tag sets the version, including the one in **Help → About** (`FWC_EDITOR_VERSION`), so `package.json` doesn't need changing. A tag with a suffix, such as `v0.2.0-beta.1`, makes a pre-release. Running the workflow by hand from the Actions tab builds the installers as the run's artifacts without releasing them.

The installers aren't code-signed: Windows SmartScreen and macOS Gatekeeper warn on first launch, and the release notes say how to get past that. On macOS the app is signed ad hoc, which Apple silicon requires. Signing for real needs a Windows code-signing certificate and an Apple Developer ID, given to electron-builder as secrets.

To build an installer for your own computer: `npm run build -w fwc-editor-electron`, then `npm run package -w fwc-editor-electron`. It goes in `apps/electron/release/`.

An app calls `mountEditor(element, { host })` (`packages/editor/src/mount.tsx`). The host (`packages/editor/src/host.ts`) holds what apps do differently. Its required members have a browser default, so an app overrides only what it changes: the web app passes nothing. A feature only some apps can offer will be an optional member, and the editor hides it where it's missing. So far:

| Host member | Web | Desktop |
| --- | --- | --- |
| `saveFile`: Export Project and Export Site | Downloads the zip | Asks where to save it |
| `projects`: where projects are kept (`ProjectStore`) | `browserProjects`: IndexedDB | `diskProjects(folders)`: folders on disk |
| `folders` (optional): folders on disk the user picked | None, so there's no Robot tab | Projects on disk, and the Robot tab |
| `window` (optional): the window, when the editor draws its title bar | None: the page's title bar is in the browser's window | The View menu (zoom, full screen, developer tools), **File → Exit**, and the shortcuts a browser keeps for itself (Ctrl+N, Ctrl+O, Ctrl+W) |

To add one, add the member to `EditorHost`, use it through `host()` in the editor, and implement it in the apps that have it. In the desktop app, a feature that needs Node or the operating system goes through the bridge:

- `src/shared/bridge.ts`: the `ElectronBridge` interface and its IPC channel names
- `src/preload/preload.ts`: exposes the bridge to the page as `window.fwcElectron`
- `src/main/main.ts`: handles the IPC calls; it rejects calls that don't come from the editor's own page
- `src/main/folders.ts`: `folders`. It reaches only folders picked in its folder dialog or made in one (and `Documents/FWC Projects`), remembered in `folders.json` in the app's data folder, and paths can't leave them
- `src/renderer/main.ts`: mounts the editor with a host that calls the bridge

The desktop app serves the built editor from `fwc://app/`, a standard scheme, so `fetch`, module workers and IndexedDB work as over HTTP. Like the web editor on plain HTTP it isn't a secure context, so the preview can open `ws://` connections to the robot. In development the page comes from `http://localhost`, which is a secure context.

The window has no frame of its own: the editor draws the title bar and its menus with Material UI, the same as in the web app, and the system draws the window's buttons over the title bar's right end (`titleBarOverlay`). The title bar leaves room for them with the CSS `env(titlebar-area-*)` values. There's no system menu bar, except on macOS.

### Projects on disk (desktop app)

In the desktop app each project is a folder, by default in `Documents/FWC Projects`; **New Project** can put it elsewhere, and **File → Open Folder** opens one that's already there, such as one made with `npm create vite`. The folder is a Vite project as Export Project makes it: `npm install` then `npm run dev` or `npm run build` run it, and its files are the ones the editor shows. The editor reads every file except `node_modules/`, `dist/` and `.git/`, and writes a file when you save it. It doesn't watch the folder, so after changing files elsewhere, close the project and open it again. **Rename Project** renames the folder. There's no Delete: delete the folder in the file manager (**File → Show in Folder**).

The project's `package.json` lists the build tools (vite, `@vitejs/plugin-react`, typescript), which the editor skips: it can't install them, and the preview doesn't need them. The editor writes `package-lock.json` when there's none or the dependencies change. After `npm install`, the lockfile can name versions the editor's offline registry doesn't have; then the editor resolves its own, in memory, and leaves npm's lockfile as it is.

### The Robot tab (desktop app)

The **Robot** tab links a project to a WPILib robot project on disk, remembered for each project. It shows four steps, each with a button that does it:

1. **Simulator WebSocket server**: adds `wpi.sim.addWebsocketsServer().defaultEnabled = true` to `build.gradle`, or turns it on where it's off. The simulator templates connect to it.
2. **Web server in the robot code**: adds `WebServer.start(5800, Filesystem.getDeployDirectory().getPath())` to the constructor of the robot class (the class that extends `TimedRobot`, `OpModeRobot` or another robot base class; `Robot.java` if several do), with its imports: `org.wpilib.*` in 2027 projects, `edu.wpi.first.*` before. It's the line Elastic uses, so a project that already has it is done. In simulation the deploy folder is the project's `src/main/deploy`, so the same line serves it on `localhost`.
3. **Dashboard in the deploy folder**: builds the dashboard as **Export Site** does and copies it to its own folder, `src/main/deploy/dashboard/<project name>/`, replacing what was there. Each editor project linked to the same robot project gets a folder there, so the robot can serve several dashboards. The editor writes `fwc-dashboard.json` in each folder and won't replace a folder without it. It also writes a landing page, `src/main/deploy/dashboard/index.html`, that links to each dashboard, and rewrites it on every copy. The Robot tab lists the robot project's dashboards, and **Remove** deletes one and takes it off the landing page. Deploying the robot code puts them on the robot: the landing page is at `http://10.TE.AM.2:5800/dashboard/` and each dashboard at `http://10.TE.AM.2:5800/dashboard/<project name>/` (the team number comes from `.wpilib/wpilib_preferences.json`). While simulating, they're at `http://localhost:5800/dashboard/`. A dashboard that an earlier version of the editor copied into `dashboard/` itself moves into a folder named after its project on the next copy.
4. **Delete old files when deploying**: sets `deleteOldFiles = true` in the `build.gradle` deploy artifact for `src/main/deploy` (DeployUtils keeps old files when it isn't set). Each dashboard build has new file names, so without it earlier builds pile up on the robot. It deletes any file in the robot's deploy folder that isn't in `src/main/deploy`, including ones put there some other way.

The edits keep the files' line endings and do nothing when the change is already there. The logic is in `packages/editor/src/robot/robotProject.ts`; it reads and writes only through the host's `folders`.

Both apps build with the editor's Vite plugin, `fwcEditor()` from `fwc-editor/vite` (`packages/editor/vite.ts`): the build info shown in **Help → About**, the offline registry as the public folder, relative URLs, ES workers, and access to the editor's files and the templates.

## Starter templates

**New Project** (in the File menu, or **+** after the project tabs) asks for a name and the template to start from, and in the desktop app the folder to make it in. Each template is a standalone Vite + React + TypeScript app in `templates/<id>/`, built with `@frc-web-components/react`, which provides the NetworkTables and simulator connections and the dashboard components. The dashboard and the Field Planner also use Material UI, and a switch in their title bars connects them to a simulated robot (`localhost`) or a real one (by team number, at `10.TE.AM.2`). The field images in their `public/field-images/` are copied from the frc-web-components repository.

| Template | What it is |
| --- | --- |
| `dashboard/`: FRC Dashboard | The default. An example competition dashboard: match info, the auto chooser, a WPILib `Field2d`, robot status and alerts. The NetworkTables keys it reads are in `src/dashboard/topics.ts`. |
| `charts/`: Charts | Live charts of robot data with [MUI X Charts](https://mui.com/x/react-charts/). `useHistory.ts` keeps the last few seconds of samples for a chart to draw, and a flywheel shooter is charted five ways: number tiles with sparklines, a battery gauge, a line chart of speed and voltage over time, a scatter plot of voltage against speed that works out kS and kV, and a bar chart of how long the flywheel takes to recover after each shot. Tune a practice flywheel's kS, kV and kP and shoot, then switch to your own robot: `YourRobot.tsx` connects by team number or to a simulated robot and reads a flywheel's values from a NetworkTables table, `/Telemetry/Shooter` by default. |
| `commands/`: Commands | The commands v3 components (`MechanismStatus`, `CommandTimeline`, `CommandTree`) and the `useScheduler` hook, with no other libraries. Run commands on a practice robot and watch them take mechanisms from each other: a sequence, parallel commands, a routine that requires nothing itself, and a command whose priority keeps others out. `practice/PracticeScheduler.ts` is a small scheduler that follows the same rules as WPILib's, and `practice/commands.ts` has the commands, each with the Java it stands for. Then switch to your own robot: `YourRobot.tsx` connects by team number or to a simulated robot and reads its scheduler, logged with Epilogue or `Telemetry.log`. |
| `custom-components/`: Custom Components | Components made from scratch with the package's hooks, with no other libraries: an auto picker, match info, a camera, a command button, a subsystem's status, a PID tuner, a preferences editor, a battery bar, a status light and alerts, each in its own short file in `components/`. `practice/usePracticeRobot.ts` is a pretend robot with one arm. It fills NetworkTables with mock data (`useNt4Store.mock`), so the components use the same hooks for it as for a real robot. Then switch to your own robot: `YourRobot.tsx` connects by team number or to a simulated robot, and `topics.ts` has the keys. |
| `field/`: Field Planner | A route planner built around the `Field` component. Click the field to add waypoints, drag them, set their headings, and send the route to the robot over NetworkTables. It shows the robot's pose with a trail behind it. Its files are examples of the Field's events, of field objects of your own (`useFieldObject`, `useFieldDraw`) and of React content on the field (`FieldElement`). The NetworkTables keys are in `src/planner/topics.ts`. |
| `field-basics/`: Field Basics | The `Field` for students new to programming, in three short, commented files and no other libraries. Click to move a target, drag the robot and a ball, and click the ball to change its color; a label shows how far the robot is from the target. `App.tsx` shows the Field, its click event, a drag event on the robot and `FieldElement`; `Target.tsx` draws with `useFieldDraw`; `Ball.tsx` is an object of your own made with `useFieldObject`. It doesn't connect to a robot. |
| `sim/`: Simulator Dashboard | Runs a robot program in the WPILib 2027 simulator from the page, over the simulator's WebSocket (HALSim WS). A driver station (modes, enable, emergency stop, alliance station, game data and a timed practice match), joystick 0 from the keyboard or a gamepad, and every device the robot program creates: motors, digital I/O, analog inputs, encoders, pneumatics, LED strips, PWMs and other SimDevices. Inputs can be changed: switch digital inputs, drag analog voltages, edit SimDevice inputs. Uses Material UI. |
| `sim-basics/`: Simulation Basics | The simulator for students new to programming, in three short, commented files and no other libraries. Enable the robot, hold a button the robot program reads on DIO 0, and watch a light it sets on DIO 1. `App.tsx` connects and enables the robot, and has the robot code to try; `PushButton.tsx` sends a value to the robot program; `Light.tsx` shows one it sends back. |
| `swerve/`: Swerve Drive | The `SwerveDrivebase` component and the `useSwerveDrive` hook, with no other libraries. Drive a practice swerve robot with the keyboard (field oriented or not) and watch each module's measured and desired state and the robot's speed and turn; `usePracticeSwerve.ts` works them out step by step, the way robot code does. Then switch to your own robot: `YourRobot.tsx` connects by team number or to a simulated robot and reads a swerve drive's table, `/Mechanisms/swerve` by default, the telemetry YAGSL 2027 and YAMS publish. Checkboxes show the display props: desired states, turning with the robot, and the red alliance's view. |

The simulator templates need the robot project to start the simulator's WebSocket server: `wpi.sim.addWebsocketsServer().defaultEnabled = true` in `build.gradle`. The simulator talks to one page at a time.

Work on them like any other project:

```sh
npm install                  # at the repository root
npm run dev:template         # builds @frc-web-components/react, then runs the dashboard's dev server
npm run dev:field-template   # the same for the Field Planner
npm run dev:field-basics     # the same for Field Basics
npm run dev:sim-template     # the same for the Simulator Dashboard
npm run dev:sim-basics       # the same for Simulation Basics
npm run dev:swerve-template  # the same for Swerve Drive
npm run dev:commands-template # the same for Commands
npm run dev:custom-components # the same for Custom Components
npm run build -w frc-dashboard
```

Run `npm run dev -w @frc-web-components/react` beside it to rebuild the package as you change it.

`packages/editor/src/template.ts` embeds every folder in `templates/` into the editor at build time. To add a template, add a folder with a `package.json` and an `index.html`: its `<title>` is the name the New dialog shows and the `description` in its `package.json` is the text under it. `dashboard` is listed first and is what the first project starts from. The in-browser copy leaves out tests (`*.test.*`, `*.spec.*`), `vite.config.*`, dotfiles, `package-lock.json` and the `scripts` field. It also drops dependencies the editor's registry can't install, such as vite. Export Project, and a new project on disk, add the scripts, tooling and config back, taken from the dashboard template. The remaining dependencies are pinned to the newest version available. When you add a runtime dependency to a template, also add it to `registry.config.json`, or new projects won't get it. The dependencies of `local` packages are added for you. Text files are built into the editor's JS. Binary files (images, fonts, audio, video, `.wasm`, `.pdf`) are emitted as separate assets and fetched when a project is created. A file that's in more than one template, such as a field image, is emitted once.

## Previewing a component

Any React component in a `.tsx` or `.jsx` file can be shown on its own, exported or not, and so can the components of installed packages, such as MUI's `Button`. Start a preview in any of these places:

- **▶ Preview _Name_** above each component in the code editor. Above the previewed one it reads **● Previewing _Name_ · Show app**.
- **Preview Component** in the code editor's right-click menu, on a component's name wherever it's used (`<Button`, or the name in its import). It previews the component the name stands for: one in the same file, in another file, or in a package.
- **▶** at the end of the file's row in the file tree.
- **▶ Preview** above the preview, for the open file.
- **▶** on a package in the **Packages** tab, for packages that depend on React. It lists the components the package exports, found from its types, with a filter box.

When a file has more than one component, the file tree and preview buttons list them to pick from. **Show app** goes back to the whole app.

A component is a top-level function, class or `const` whose name is PascalCase (`NumberCard`, not `COLORS`), or the file's default export. They are found from the text as you type, without waiting for TypeScript. A component that isn't exported is previewed from a copy of its file that exports it. The generated code can't import it, so the props panel asks you to add `export`.

- The **Props** tab under the preview, next to the **Console** tab, lists the component's props, read from its TypeScript types: text, numbers, true/false, string unions, lists of those, and plain objects and lists of them, such as WPILib structs. Set each prop to a fixed **Value** or to a NetworkTables **Topic**. The topic list shows only topics of a matching type, as published to the preview. A struct topic matches an object prop with its fields, read from the struct's schema: a `Rotation2d` topic fits a prop typed `{ value: number }`, and a `SwerveModuleVelocity[]` topic one typed `{ velocity: number; angle: { value: number } }[]`. Fields the prop marks optional may be missing, and the topic may have fields the prop doesn't read. An object's value is typed as JSON. `children` that can be text, as in most components, is set as text. Props of other types (callbacks, class instances, objects nested more than four deep or with more than 24 fields, such as `style`) can only be set in code. Required props start with a value.
- **Copy code** and **Save as file…** turn the settings into a new component that renders this one, reading topics with `useNTValue`. The new component takes no props, so it can be previewed and used anywhere. Generating is one way: after you edit the new file, the panel doesn't read it back.
- If the project has `src/preview.tsx`, its default export wraps the component, for example to apply the app's theme. It shouldn't connect to a robot: the editor connects the preview to the robot picked in the **Topics** tab.
- Topic bindings use the NetworkTables store from `@frc-web-components/react`: `useNt4Store` (topic values and types for the preview) and `useNTValue` (for the generated code). Projects made before the package, with `src/store/useNt4Store.ts` and `src/store/useNetworktables.tsx`, use those files instead. Projects with neither can still set fixed values.
- Prop values and topics are remembered for each file in that browser. Changing them doesn't rebuild. Saving the file rebuilds and reads its props again.

The template's `src/dashboard/NumberCard.tsx` is an example to try it on.

## NetworkTables topics

The **Topics** tab in the sidebar shows the topics the preview sees as a tree, grouped by the parts of their names, with each topic's current value (or its type, for values without a short form). Struct and array topics open, like folders, to show their fields and items with their values, such as `0 › angle › value` of a `SwerveModuleVelocity[]` (the first 100 for big values). It works for the whole app and for a previewed component, in projects that use `@frc-web-components/react` as the template does. To find a topic, filter by name, by value (a struct or array topic matches on its fields' values, and opens to show the fields that match) or by type; the filters combine.

While a component is previewed, the tab also picks the robot it connects to: **Simulation** (`localhost`) or **Robot**, by team number. The choice is remembered and changing it doesn't rebuild. The whole app picks its robot in its own title bar.

- Drag a topic onto a prop in the **Props** panel to bind the prop to it. While dragging, the props the topic fits are outlined, and the others are dimmed and refuse it.
- Drag a topic into code to insert its name: as is inside a string, as in `useNTValue('')`, and in quotes elsewhere.

## Architecture

The editor, in `packages/editor/`:

```
vite.ts                  Vite plugin the apps build the editor with
src/
  index.ts               the library's entry: mountEditor and the host types
  mount.tsx              mountEditor(): renders the editor with the app's host
  host.ts                what apps do differently (EditorHost), with the browser's defaults
  lib/projects.ts        where projects are kept: IndexedDB (browserProjects) or folders on disk (diskProjects)
  robot/robotProject.ts  the Robot tab's checks and edits of a WPILib robot project
  workspace.ts           central controller: open projects, files, models, save/build/install/export
  theme.ts               the Material UI theme of the title bar, its menus and the start page
  bundler/
    bundler.worker.ts    esbuild-wasm in a Web Worker, holding an in-memory copy of the files
    resolve.ts           Node-style resolution (exports/imports conditions, browser field)
    html.ts              index.html -> preview srcdoc / exported page
  npm/
    registry.ts          package sources: bundled, imported (IndexedDB), online (opt-in)
    install.ts           dependency resolution (npm-style hoisting) + lockfile + extraction
    tar.ts               .tgz reader
  editor/monaco.ts       Monaco workers, TS options, node_modules .d.ts -> extra libs
  editor/drop.ts         inserts text and topics dropped into the code editor
  editor/codelens.ts     "▶ Preview" code lenses above components
  editor/previewAction.ts  "Preview Component" in the right-click menu, on a component's name
  preview/runtime.ts     console/error forwarding injected into the preview iframe
  preview/components.ts  finds the components in a file, and its imports, for the preview buttons and code lenses
  preview/props.ts       reads a component's props, and a package's components, through Monaco's TypeScript worker
  preview/harness.ts     entry points: one component with props from the editor, or the app;
                         both report NetworkTables topics to the editor
  preview/codegen.ts     prop bindings -> generated component source
  components/            React UI: TitleBar.tsx (menus, project tabs), StartPage.tsx (no project open);
                         TextPrompt.tsx stands in for window.prompt(), which Electron lacks
scripts/build-registry.mjs   builds public/registry/ at build time
```

### Why it is built this way

These constraints come from serving over plain HTTP:

| Not available on HTTP (insecure context) | Used instead |
| --- | --- |
| Service Workers | Preview is an `iframe srcdoc` (sandboxed, no `allow-same-origin`) that talks to the editor with `postMessage` |
| SharedArrayBuffer (WebContainers) | esbuild-wasm on a single thread in a Worker |
| OPFS | IndexedDB (`idb-keyval`) |
| `crypto.randomUUID`, `crypto.subtle` | `crypto.getRandomValues` |

- The exported site uses IIFE bundles loaded with `<script defer>`, not ES modules, so it also works from `file://`. The JS and CSS sit next to `index.html`, and imported assets go in `assets/`.
- Files in the project's `public/` folder are copied to the root of the exported zip. In the preview they're served as data URLs: references in `index.html` are inlined, and the preview runtime maps relative and root-relative URLs (such as `./images/logo.png`) when code loads them through image, media or link `src`/`href`, `fetch` or `XMLHttpRequest`. URLs in CSS and `srcset` aren't mapped.

### Limitations
- Package install scripts never run, and packages with native or Node-only code won't work in the browser. Node built-ins resolve to empty modules, with a warning.
- Only registry versions, ranges and `npm:` aliases are supported (no git or URL dependencies).
- Builds are IIFE, so top-level `await` isn't supported in project code.
- Preview code runs in an opaque origin, so `localStorage` and `IndexedDB` throw inside the preview. `fetch` and WebSocket work.
- `navigator.clipboard` is unavailable on HTTP. Copy and paste in the editor still work with keyboard shortcuts.

## License

MIT. See [LICENSE](LICENSE).
