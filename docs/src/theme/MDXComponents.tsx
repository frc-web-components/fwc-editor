// Components every page can use without importing them.
import MDXComponents from '@theme-original/MDXComponents';
import { Live } from '@site/src/components/live/Live';
import { Figure, Gallery, Video } from '@site/src/components/Media';

export default {
  ...MDXComponents,
  Figure,
  Gallery,
  Live,
  Video,
};
