import type { ReactNode } from 'react';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import styles from './index.module.css';

const FEATURES: { title: string; body: ReactNode }[] = [
  {
    title: 'Works with no internet',
    body: 'The editor, its packages and your dashboards run from a static site or a desktop app. Nothing is fetched from the internet, so it works at an event.',
  },
  {
    title: 'Live robot data while you build',
    body: 'Connect to the robot simulator or your robot, browse its NetworkTables topics, and drag a topic onto a component to show it.',
  },
  {
    title: 'Real React and TypeScript',
    body: 'A dashboard is an ordinary React app. Use any component library, and export it as a Vite project that runs with npm.',
  },
  {
    title: 'Served by your robot',
    body: 'The desktop app puts the dashboard in your robot project, so deploying the robot code puts the dashboard on the robot.',
  },
];

const GUIDES: { title: string; to: string; body: string }[] = [
  { title: 'Getting started', to: '/guide/getting-started/', body: 'Open the editor, find your way around and make your first change.' },
  { title: 'Your first dashboard', to: '/dashboards/first-dashboard/', body: 'Show live robot values: preview a component, bind its props to topics, and add it to the app.' },
  { title: 'Putting a dashboard on the robot', to: '/guide/robot-tab/', body: 'Link a WPILib robot project and serve the dashboard from the robot or the simulator.' },
  { title: 'Starter templates', to: '/dashboards/templates/', body: 'Nine projects to start from: a match dashboard, charts, the field, commands, custom components, swerve and the simulator.' },
];

export default function Home(): ReactNode {
  const { siteConfig } = useDocusaurusContext();
  return (
    <Layout title="Documentation" description={siteConfig.tagline}>
      <header className={styles.hero}>
        <div className="container">
          <h1 className={styles.title}>{siteConfig.title}</h1>
          <p className={styles.tagline}>{siteConfig.tagline}</p>
          <div className={styles.buttons}>
            <Link className="button button--primary button--lg" to="/guide/getting-started/">
              Get started
            </Link>
            <Link className="button button--secondary button--lg" to="/dashboards/">
              Build dashboards
            </Link>
          </div>
          <video
            className={styles.shot}
            src={useBaseUrl('/video/hero.mp4')}
            poster={useBaseUrl('/img/screenshots/workbench.png')}
            aria-label="The FWC Editor making its first project, with the dashboard's live preview beside the code"
            autoPlay
            muted
            loop
            playsInline
          />
        </div>
      </header>
      <main className="container margin-vert--xl">
        <div className="row">
          {FEATURES.map((f) => (
            <div key={f.title} className="col col--3 margin-bottom--lg">
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </div>
          ))}
        </div>
        <div className="row">
          {GUIDES.map((g) => (
            <div key={g.to} className="col col--6 margin-bottom--lg">
              <Link to={g.to} className={styles.card}>
                <h3>{g.title} →</h3>
                <p>{g.body}</p>
              </Link>
            </div>
          ))}
        </div>
      </main>
    </Layout>
  );
}
