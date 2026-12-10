// React components for robot dashboards. Each takes its data as props: bind them to
// NetworkTables with useNTValue. Props that take a struct topic are typed with the
// struct's fields (see structs.ts), so the topic's value goes straight in. The 3D field
// is in '@frc-web-components/react/field3d'.

export type { StyleProps } from './util.js';
// WPILib structs as NetworkTables decodes them, for props that take struct topics.
export type { ChassisSpeeds, Pose2d, Rotation2d, SwerveModuleState, Translation2d } from './structs.js';

export { Axis } from './Axis.js';
export type { AxisProps } from './Axis.js';
export { Bar } from './Bar.js';
export type { BarProps } from './Bar.js';
export { NumberBar, VoltageView, Accelerometer } from './NumberBar.js';
export type { NumberBarProps } from './NumberBar.js';
export { ThreeAxisAccelerometer } from './ThreeAxisAccelerometer.js';
export type { ThreeAxisAccelerometerProps } from './ThreeAxisAccelerometer.js';
export { BooleanBox } from './BooleanBox.js';
export type { BooleanBoxProps } from './BooleanBox.js';
export { Encoder } from './Encoder.js';
export type { EncoderProps } from './Encoder.js';
export { Gauge } from './Gauge.js';
export type { GaugeProps } from './Gauge.js';
export { Gyro } from './Gyro.js';
export type { GyroProps } from './Gyro.js';
export { Label, NumberLabel } from './Labels.js';
export type { LabelProps, NumberLabelProps } from './Labels.js';
export { Icon, iconset } from './Icon.js';
export type { IconName, IconProps } from './Icon.js';
export { BasicFmsInfo, useFmsInfo, decodeFmsControlData } from './BasicFmsInfo.js';
export type { BasicFmsInfoProps, FmsInfo } from './BasicFmsInfo.js';
export { NetworkAlerts } from './NetworkAlerts.js';
export type { AlertLevel, NetworkAlertsProps } from './NetworkAlerts.js';
export { Logger } from './Logger.js';
export type { LoggerProps, LogLevel } from './Logger.js';
export { Pdp } from './Pdp.js';
export type { PdpProps } from './Pdp.js';
export { KeyValueTable } from './KeyValueTable.js';
export type { KeyValueTableProps } from './KeyValueTable.js';

// Controls
export { NumberSlider } from './NumberSlider.js';
export type { NumberSliderProps } from './NumberSlider.js';
export { ToggleButton } from './ToggleButton.js';
export type { ToggleButtonProps } from './ToggleButton.js';
export { ToggleSwitch } from './ToggleSwitch.js';
export type { ToggleSwitchProps } from './ToggleSwitch.js';
export { ToggleGroup, Relay } from './ToggleGroup.js';
export type { ToggleGroupProps, RelayProps, RelayValue } from './ToggleGroup.js';
export { CheckboxGroup } from './CheckboxGroup.js';
export type { CheckboxGroupProps } from './CheckboxGroup.js';
export { SendableChooser } from './SendableChooser.js';
export type { SendableChooserProps } from './SendableChooser.js';
export { Preferences } from './Preferences.js';
export type { PreferencesProps, PreferenceValues } from './Preferences.js';
export { PidCommand, PidController, ProfiledPidController } from './Pid.js';
export type {
  PidCommandProps,
  PidCommandValues,
  PidControllerProps,
  PidControllerValues,
  ProfiledPidControllerProps,
  ProfiledPidControllerValues,
} from './Pid.js';
export { RobotCommand, RobotSubsystem } from './CommandBased.js';
export type { RobotCommandProps, RobotSubsystemProps } from './CommandBased.js';
export { ScoringGrid } from './ScoringGrid.js';
export type { ScoringGridProps } from './ScoringGrid.js';

// Drawings
export * from './drivebases/index.js';
export { Mechanism2d, useMechanism2dRoots } from './Mechanism2d.js';
export type { Mechanism2dLine, Mechanism2dProps, Mechanism2dRoot } from './Mechanism2d.js';
export { LineChart, LineChartAxis, LineChartData, LineChartLegend } from './LineChart.js';
export type {
  ChartLegendDirection,
  ChartLegendPosition,
  LineChartAxisProps,
  LineChartDataProps,
  LineChartLegendProps,
  LineChartProps,
} from './LineChart.js';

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

// Reading NetworkTables tables as trees
export { buildNTTree, useNTSubtree, useNTTree } from './ntTree.js';
export type { NTNode } from './ntTree.js';
