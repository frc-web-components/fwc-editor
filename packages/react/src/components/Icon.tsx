import { cx, useStyles } from './util.js';
import type { StyleProps } from './util.js';

const css = `
.fwc-icon {
  display: inline-block;
  width: 24px;
  height: 24px;
}
.fwc-icon > svg {
  display: block;
  width: 100%;
  height: 100%;
}
`;

/** SVG paths of the built-in icons, in a 24 by 24 view box. */
export const iconset = {
  check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z',
  'check-circle':
    'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm4.59-12.42L10 14.17l-2.59-2.58L6 13l4 4 8-8z',
  close:
    'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z',
  edit: 'M14.06 9.02l.92.92L5.92 19H5v-.92l9.06-9.06M17.66 3c-.25 0-.51.1-.7.29l-1.83 1.83 3.75 3.75 1.83-1.83c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.2-.2-.45-.29-.71-.29zm-3.6 3.19L3 17.25V21h3.75L17.81 9.94l-3.75-3.75z',
} as const;

export type IconName = keyof typeof iconset;

export interface IconProps extends StyleProps {
  /** The fill color. */
  color?: string;
  /** A built-in icon. Leave it out, or set it to "Custom", to draw `svgPath` instead. */
  icon?: IconName | 'Custom' | '';
  /** An SVG path to draw when `icon` isn't set. */
  svgPath?: string;
  /** The view box `svgPath` is drawn in. */
  viewBox?: string;
}

/** A built-in icon or an SVG path. */
export function Icon({ color = '#000000', icon = '', svgPath = '', viewBox = '0 0 24 24', className, style }: IconProps) {
  useStyles('icon', css);
  const isCustom = icon === 'Custom' || !icon;
  return (
    <span className={cx('fwc-icon', className)} style={style}>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox={isCustom ? viewBox : '0 0 24 24'} fill={color}>
        <path d={isCustom ? svgPath : iconset[icon]} />
      </svg>
    </span>
  );
}

export default Icon;
