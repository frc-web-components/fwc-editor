# FWC Editor docs

The user guide for FWC Editor and the guide to building dashboards with it. It's a
[Docusaurus](https://docusaurus.io) site written in MDX, and builds to static files.

## Run and build

The docs are their own npm project, separate from the root workspaces:

```sh
cd docs
npm install
npm start          # dev server with live reload, http://localhost:3000
npm run build      # static site in docs/build
npm run serve      # serve docs/build locally
npm run typecheck  # config, components and capture scripts
```

The build fails on broken links. Search is built into the site, so it also works
offline.

## Deploy

The site is published on GitHub Pages at
<https://frc-web-components.github.io/fwc-editor-docs/>, from the `fwc-editor-docs/`
folder of the
[frc-web-components.github.io](https://github.com/frc-web-components/frc-web-components.github.io)
repository. It sits next to `fwc-editor/`, the editor itself, rather than inside it, so
replacing the editor's build doesn't remove the docs.

To update it, build and replace that folder's contents:

```sh
cd docs && npm run build
rm -rf ../../frc-web-components.github.io/fwc-editor-docs
cp -r build ../../frc-web-components.github.io/fwc-editor-docs
```

Then commit and push that repository.

To serve the site from somewhere else, set these when you build (`DOCS_BASE_URL` must
start and end with `/`):

```sh
DOCS_URL=https://example.org DOCS_BASE_URL=/docs/ npm run build
```

## Layout

| Path | What's there |
| --- | --- |
| `docs/guide/` | **Using the editor**: projects, editing, previewing, sources, packages, sharing, the desktop app |
| `docs/dashboards/` | **Building dashboards**: templates, a tutorial, NetworkTables, components, topics |
| `sidebars.ts` | The two sidebars' order |
| `src/components/Media.tsx` | `<Figure>`, `<Gallery>` and `<Video>`, available in every MDX page |
| `src/pages/index.tsx` | The home page |
| `static/img/screenshots/`, `static/video/` | Screenshots and recordings, all made by `capture/` |
| `capture/` | Scripts that drive the real editor to make the screenshots and recordings |

In MDX, `<Figure src="props-panel" alt="…" />` shows `static/img/screenshots/props-panel.png`.
`<Video src="edit-save" />` plays `static/video/edit-save.mp4`.

## Regenerating screenshots and videos

The pictures aren't drawn by hand. `capture/` uses Playwright to drive the built web app
and the built desktop app, with a robot simulation feeding them data. It records the
screen as H.264 MP4s and saves screenshots. Re-run it when the editor's UI changes.

### What it needs

1. **The editor apps, built.** From the repository root:

   ```sh
   npm run registry          # if packages/react or wpilib-ws changed
   npm run build:packages
   npm run build -w fwc-editor-web -w fwc-editor-electron
   ```

2. **Playwright's Chromium and ffmpeg.** Install Chromium once with
   `npx playwright install chromium` (from `docs/`). `ffmpeg` must be on `PATH`.

3. **A robot simulation.** Use a WPILib robot project, ideally 2027, that serves the
   dashboard folder through its WebServer. Run its simulation with the HALSim
   WebSockets server turned on: `./gradlew simulateJava`, or `./gradlew run` in 2027
   projects. Its NetworkTables server (5810), simulator WebSocket (3300) and web server
   (5800) must be listening.

4. **The practice robot.** It publishes the topics the FRC Dashboard template reads:
   match info, auto chooser, alerts, field and shooter values. It needs `pyntcore`
   (`pip install pyntcore`). It joins the simulation as a NetworkTables client:

   ```sh
   python capture/practice_robot.py            # with the simulation running
   python capture/practice_robot.py --server   # or on its own, without a simulation
   ```

   2027 robots publish match info under `/DriverStation`, not `/FMSInfo`. So the
   practice robot is what fills in the Dashboard template's match panel.

5. **`FWC_DOCS_ROBOT`**, for the desktop scenes. It's the path of the robot project
   whose simulation is running. **Use a copy of your robot project.** The Robot-tab
   scenes work on copies of it in `capture/.work`, but `desktop:robot-served` adds a
   `deploy/dashboard` folder to the project itself, because only the running project
   gets served.

### Run it

```sh
cd docs
npm run capture -- --list                    # scene names
FWC_DOCS_ROBOT=/path/to/robot-copy npm run capture        # every scene
npm run capture -- web:first-run templates:charts         # some scenes
npm run capture -- web                                    # one group: web, templates or desktop
```

On Windows PowerShell, set the variable first: `$env:FWC_DOCS_ROBOT = 'C:\path\to\robot-copy'`.

Scenes write straight into `static/img/screenshots/` and `static/video/`. If a scene
fails, its last screen is saved as `capture/.work/failed-<group>-<scene>-<n>.png`. Its
scratch state also goes in `capture/.work/` (gitignored), including the desktop app's
user data, documents and robot copies. The desktop app shows those scratch paths as
`C:\Users\you\Documents\…`.

A few details make the recordings readable:

- An injected cursor shows where each click lands, and stays visible above dialogs.
- Numbered callouts label the annotated screenshots.
- Screenshots are taken at CSS pixels, so they come out the same size on any display.
