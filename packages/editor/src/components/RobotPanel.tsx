import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { host } from '../host';
import { errorMessage, useStore } from '../lib/store';
import { workspace } from '../workspace';
import { askChoice } from './TextPrompt';
import {
  DASHBOARD_DIR,
  WEB_SERVER_PORT,
  inspectRobotProject,
  removeDashboard,
  setUpDeleteOldFiles,
  setUpWebServer,
  setUpWebsockets,
  teamAddress,
  type RobotProjectInfo,
} from '../robot/robotProject';

const folderName = (path: string) => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;

function Step({ done, title, children, action }: { done: boolean; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <li className={'robot-step' + (done ? ' done' : '')}>
      <span className="robot-step-mark" aria-label={done ? 'Done' : 'To do'}>
        {done ? '✓' : '○'}
      </span>
      <div className="robot-step-body">
        <div className="robot-step-title">{title}</div>
        <div className="robot-step-detail">{children}</div>
        {action && <div className="robot-step-action">{action}</div>}
      </div>
    </li>
  );
}

/**
 * The Robot tab: links the dashboard to a WPILib robot project on disk, sets the
 * project up to serve it, and copies the dashboard's build into it. Desktop app only.
 */
export function RobotPanel() {
  const folders = host().folders!;
  const root = useStore(workspace.store, (s) => s.robotProject);
  const project = useStore(workspace.store, (s) => s.projectName);
  const [info, setInfo] = useState<RobotProjectInfo>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const refresh = useCallback(async () => {
    if (!root) return setInfo(undefined);
    try {
      setInfo(await inspectRobotProject(folders, root, project));
      setError('');
    } catch (e) {
      setInfo(undefined);
      setError(errorMessage(e));
    }
  }, [folders, root, project]);
  useEffect(() => void refresh(), [refresh]);

  const run = async (name: string, action: () => Promise<unknown>) => {
    setBusy(name);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy('');
      await refresh();
    }
  };

  const choose = () =>
    void run('choose', async () => {
      const folder = await folders.pick('Choose a robot project');
      if (folder) workspace.linkRobotProject(folder);
    });

  return (
    <div className="robot-panel">
      <div className="panel-toolbar">
        <span className="panel-title">Robot project</span>
        <span className="spacer" />
        {root && (
          <button onClick={() => void refresh()} title="Look at the robot project again">
            ⟳
          </button>
        )}
      </div>
      <div className="robot-scroll">
        {!root ? (
          <>
            <p className="muted">
              Link this dashboard to a WPILib robot project. The robot code can then serve the dashboard, from the robot or the simulator.
            </p>
            <button className="primary" onClick={choose} disabled={!!busy}>
              Choose robot project…
            </button>
          </>
        ) : (
          <>
            <div className="robot-folder" title={root}>
              <strong>{folderName(root)}</strong>
              <span className="muted small">{root}</span>
              <span className="robot-folder-buttons">
                <button onClick={choose} disabled={!!busy}>
                  Change…
                </button>
                <button onClick={() => workspace.linkRobotProject(undefined)} disabled={!!busy}>
                  Unlink
                </button>
              </span>
            </div>
            {error && <div className="pkg-status error">{error}</div>}
            {info && <Steps info={info} busy={busy} run={run} />}
          </>
        )}
      </div>
    </div>
  );
}

function Steps({ info, busy, run }: { info: RobotProjectInfo; busy: string; run: (name: string, action: () => Promise<unknown>) => void }) {
  const folders = host().folders!;
  const root = workspace.state.robotProject!;
  const { websockets, robot, webServerIn, dashboard, dashboardFolder, blockedBy, dashboards, team, deleteOldFiles } = info;
  const serving = 'path' in robot ? robot.webServer || !!webServerIn : !!webServerIn;
  const dashboardUrl = (address: string, folder?: string) =>
    `http://${address}:${WEB_SERVER_PORT}/dashboard/${folder === undefined ? '' : encodeURIComponent(folder) + '/'}`;
  const dir = `${DASHBOARD_DIR}/${dashboardFolder}/`;
  const remove = async (folder: string, project: string) => {
    const answer = await askChoice(
      `Remove the dashboard "${project}" from the robot project?`,
      ['Cancel', 'Remove'],
      `Deletes ${DASHBOARD_DIR}/${folder}/ and takes it off the landing page. Copy it again from its project to bring it back.`,
    );
    if (answer === 'Remove') run('remove:' + folder, () => removeDashboard(folders, root, folder));
  };

  return (
    <>
      {websockets === null && <div className="pkg-status warn">This folder has no build.gradle. Is it a WPILib robot project?</div>}
      <ol className="robot-steps">
        <Step
          done={websockets === 'on'}
          title="Simulator WebSocket server"
          action={
            websockets !== null &&
            websockets !== 'on' && (
              <button onClick={() => run('websockets', () => setUpWebsockets(folders, root))} disabled={!!busy}>
                Turn on
              </button>
            )
          }
        >
          {websockets === 'on' ? (
            <>build.gradle starts it when you simulate the robot code, for the simulator templates to connect to.</>
          ) : (
            <>
              Adds <code>wpi.sim.addWebsocketsServer().defaultEnabled = true</code> to build.gradle. The simulator templates connect to it.
            </>
          )}
        </Step>

        <Step
          done={serving}
          title="Web server in the robot code"
          action={
            !serving &&
            'path' in robot && (
              <button onClick={() => run('webserver', () => setUpWebServer(folders, root))} disabled={!!busy}>
                Add
              </button>
            )
          }
        >
          {serving ? (
            <>
              {webServerIn ?? ('path' in robot ? robot.path : '')} serves the deploy folder, on port {WEB_SERVER_PORT} if it uses the usual line.
            </>
          ) : 'path' in robot ? (
            <>
              Adds <code>WebServer.start({WEB_SERVER_PORT}, Filesystem.getDeployDirectory().getPath())</code> to the constructor in {robot.path}, as
              Elastic does.
            </>
          ) : (
            <span className="error-text">{robot.error}</span>
          )}
        </Step>

        <Step
          done={dashboard === 'ours'}
          title="Dashboard in the deploy folder"
          action={
            <button className="primary" onClick={() => run('copy', () => workspace.copyDashboardToRobot())} disabled={!!busy || !!blockedBy}>
              {busy === 'copy' ? 'Copying…' : dashboard === 'ours' ? 'Copy again' : 'Copy build'}
            </button>
          }
        >
          {blockedBy ? (
            <span className="error-text">{blockedBy} has files the editor didn't put there. Move them to copy the dashboard.</span>
          ) : (
            <>
              {dashboard === 'ours' ? 'Copied to' : 'Builds the dashboard and copies it to'} {dir}, next to the robot project's other dashboards. Copy
              again after you change the dashboard.
            </>
          )}
        </Step>

        <Step
          done={deleteOldFiles === 'on'}
          title="Delete old files when deploying"
          action={
            deleteOldFiles === 'off' && (
              <button onClick={() => run('deleteOldFiles', () => setUpDeleteOldFiles(folders, root))} disabled={!!busy}>
                Turn on
              </button>
            )
          }
        >
          {deleteOldFiles === null ? (
            <>build.gradle doesn't deploy src/main/deploy, so there's nothing to set.</>
          ) : deleteOldFiles === 'on' ? (
            <>Deploying deletes files on the robot that aren't in src/main/deploy any more, such as earlier dashboard builds.</>
          ) : (
            <>
              Sets <code>deleteOldFiles = true</code> in build.gradle. Each dashboard build has new file names, so without it earlier builds pile up on the
              robot. It deletes any file in the robot's deploy folder that isn't in src/main/deploy, including ones put there some other way.
            </>
          )}
        </Step>
      </ol>

      {serving && dashboard === 'ours' && (
        <div className="robot-urls">
          <div className="robot-urls-title">This dashboard</div>
          <Link label="Simulation" url={dashboardUrl('localhost', dashboardFolder)} />
          {team !== null && <Link label="Robot, after you deploy" url={dashboardUrl(teamAddress(team), dashboardFolder)} />}
        </div>
      )}

      {dashboards.length > 0 && (
        <div className="robot-urls">
          <div className="robot-urls-title">Dashboards in the robot project</div>
          <ul className="robot-dashboards">
            {dashboards.map((d) => (
              <li key={d.folder}>
                <span className="robot-dashboard-name" title={`${DASHBOARD_DIR}/${d.legacy ? '' : d.folder + '/'}`}>
                  {d.project}
                  {d.folder === dashboardFolder && <span className="muted"> (this one)</span>}
                  {d.legacy && <span className="muted"> (moves to {d.folder}/ on the next copy)</span>}
                </span>
                <button onClick={() => void remove(d.folder, d.project)} disabled={!!busy} title={`Delete ${DASHBOARD_DIR}/${d.folder}/`}>
                  {busy === 'remove:' + d.folder ? 'Removing…' : 'Remove'}
                </button>
              </li>
            ))}
          </ul>
          {serving && (
            <>
              <div className="muted">A page that links to each of them:</div>
              <Link label="Simulation" url={dashboardUrl('localhost')} />
              {team !== null && <Link label="Robot, after you deploy" url={dashboardUrl(teamAddress(team))} />}
            </>
          )}
        </div>
      )}
    </>
  );
}

function Link({ label, url }: { label: string; url: string }) {
  return (
    <div>
      {label}:{' '}
      <a href={url} target="_blank" rel="noreferrer">
        {url}
      </a>
    </div>
  );
}
