// React components for robot dashboards: the ones that take real work to draw. Choosers, PID
// tuning, preferences, alerts and the like are a hook from ../hooks and a little markup, as
// the Custom Components template shows.
//
// Each component takes its data as props: bind them to NetworkTables with useNTValue and the
// other hooks. Props that take a struct
// topic are typed with the struct's fields (see structs.ts), so the topic's value goes
// straight in. The 3D field is in '@frc-web-components/react/field3d'.

export type { StyleProps } from './util.js';

export { NumberBar } from './NumberBar.js';
export type { NumberBarProps } from './NumberBar.js';
export { Gyro } from './Gyro.js';
export type { GyroProps } from './Gyro.js';

// WPILib commands v3: the scheduler, read from its protobuf telemetry
export * from './commands/index.js';

// Drawings
export * from './drivebases/index.js';
export { Mechanism2d } from './Mechanism2d.js';
export type { Mechanism2dProps } from './Mechanism2d.js';

// The 2D field
export { Field, useFieldDraw, useFieldObject } from './field/Field.js';
export type {
  FieldClick,
  FieldDragEvent,
  FieldDraw,
  FieldDrawApi,
  FieldHit,
  FieldObjectEvents,
  FieldObjectOptions,
  FieldPoint,
  FieldPointerEvent,
  FieldProps,
  FieldTransform,
} from './field/Field.js';
export { FieldPath, FieldRobot } from './field/FieldObjects.js';
export type { FieldObjectProps, FieldPathProps, FieldRobotProps } from './field/FieldObjects.js';
export { FieldElement } from './field/FieldElement.js';
export type { FieldElementAnchor, FieldElementProps } from './field/FieldElement.js';
export { distanceToPolyline, pointInPolygon, pointInRotatedRect } from './field/geometry.js';
export { fieldConfigs } from './field/fieldConfigs.js';
export type { FieldConfig } from './field/fieldConfigs.js';
export { baseUnit, convertUnit, getPoses, toBaseConversions, unitAliases } from './field/units.js';

// The canvas
export { Canvas, CanvasGroup, useCanvasDraw } from './canvas/Canvas.js';
export type { CanvasDraw, CanvasDrawApi, CanvasGroupProps, CanvasProps } from './canvas/Canvas.js';
export { CanvasCircle, CanvasLine, CanvasNGon, CanvasRect, CanvasText } from './canvas/CanvasShapes.js';
export type {
  CanvasCircleProps,
  CanvasLineProps,
  CanvasNGonProps,
  CanvasRectProps,
  CanvasTextProps,
  XOrigin,
  YOrigin,
} from './canvas/CanvasShapes.js';
export { CanvasMjpgStream } from './canvas/CanvasMjpgStream.js';
export type { CanvasMjpgStreamProps } from './canvas/CanvasMjpgStream.js';
