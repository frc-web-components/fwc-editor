import type { CSSProperties } from 'react';
import { Prism, normalizeTokens } from 'prism-react-renderer';
import type { PrismTheme } from 'prism-react-renderer';

const LANGUAGE = 'tsx';

/** A piece of a line of code, and how it looks. */
export interface Piece {
  text: string;
  style: CSSProperties;
}

/**
 * The lines of an example's code, in the same colors as the site's other code blocks. It
 * does what prism-react-renderer's <Highlight> does. That one only works in a React render,
 * and the full editor (live/editor) needs the colors as the reader types.
 * The FWC editor has the same colors, from packages/editor/src/editor/highlight.ts.
 */
export function highlight(code: string, theme: PrismTheme): Piece[][] {
  // Prism's support for JSX is partly in these hooks.
  const env = { code, language: LANGUAGE, grammar: Prism.languages[LANGUAGE], tokens: [] as ReturnType<typeof Prism.tokenize> };
  Prism.hooks.run('before-tokenize', env);
  env.tokens = Prism.tokenize(env.code, env.grammar);
  Prism.hooks.run('after-tokenize', env);

  const styles = theme.styles.filter(({ languages }) => !languages || languages.includes(LANGUAGE));
  const styleOf = (type: string) => styles.filter(({ types }) => types.includes(type)).map(({ style }) => style);
  return normalizeTokens(env.tokens).map((line) =>
    line
      .filter(({ empty }) => !empty)
      .map(({ types, content }) => ({
        text: content,
        style: Object.assign({ color: theme.plain.color }, ...types.flatMap(styleOf)) as CSSProperties,
      })),
  );
}
