import type { ReactNode } from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';
import styles from './Media.module.css';

interface FigureProps {
  /** A screenshot's name, from static/img/screenshots/ without ".png", or a path from the site's root. */
  src: string;
  alt: string;
  caption?: ReactNode;
  /** Shows it no wider than this many pixels, for small screenshots such as a menu. */
  width?: number;
}

const screenshot = (src: string) => (src.startsWith('/') ? src : `/img/screenshots/${src}.png`);

/** A screenshot with a caption. Clicking it opens it at full size. */
export function Figure({ src, alt, caption, width }: FigureProps) {
  const url = useBaseUrl(screenshot(src));
  return (
    <figure className={styles.figure}>
      <a href={url} target="_blank" rel="noopener noreferrer" title="Open at full size">
        <img src={url} alt={alt} loading="lazy" style={width ? { maxWidth: width } : undefined} />
      </a>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

interface VideoProps {
  /** A recording's name, from static/video/ without ".mp4". */
  src: string;
  /** What the recording shows, for people who can't see it. */
  title: string;
  caption?: ReactNode;
}

/** A short recording of the editor, played on a loop like an animated picture, with controls to pause it. */
export function Video({ src, title, caption }: VideoProps) {
  const url = useBaseUrl(`/video/${src}.mp4`);
  return (
    <figure className={styles.figure}>
      <video src={url} title={title} aria-label={title} autoPlay muted loop playsInline controls preload="metadata" />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Screenshots side by side, as a gallery. */
export function Gallery({ children }: { children: ReactNode }) {
  return <div className={styles.gallery}>{children}</div>;
}
