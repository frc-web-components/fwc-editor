// React hooks that connect a component to a robot: to topics and tables in NetworkTables,
// and to the objects WPILib publishes there. They're the starting point for components of
// your own. None of them draws anything, and this entry point
// ('@frc-web-components/react/hooks') loads none of the package's components.
//
// Hooks that take a table's key return an object. Most of them have `exists`, which is
// false until the robot has published the table, and fall back to empty values until then.

// The stores: the NetworkTables connection and its topics, and which robot to connect to.
export { default as useNt4Store } from '../store/useNt4Store.js';
export type { MockRobot, MockTopics, Nt4State, TopicState } from '../store/useNt4Store.js';
export { addressFor, parseTeamNumber, useConnectionSettings } from '../store/useConnectionSettings.js';
export type { ConnectionMode, ConnectionSettings } from '../store/useConnectionSettings.js';

// Any topic or table
export { useNTConnection, useNTKeyExists, useNTKeys, useNTTables, useNTValue } from './useNetworkTables.js';
export { buildNTTree, useNTSubtree, useNTTree } from './useNTTree.js';
export type { NTNode } from './useNTTree.js';
export { useTunable } from './useTunable.js';

// Controls
export { useSendableChooser } from './useSendableChooser.js';
export type { SendableChooserState } from './useSendableChooser.js';
export { usePreference, usePreferences } from './usePreferences.js';
export type { PreferencesState, PreferenceValue } from './usePreferences.js';
export { usePidController, useProfiledPidController } from './usePid.js';
export type { PidControllerState, PidValues, ProfiledPidControllerState, ProfiledPidValues } from './usePid.js';

// Commands v3
export {
  HIGHEST_PRIORITY,
  LOWEST_PRIORITY,
  commandTree,
  formatPriority,
  mechanismUses,
  useScheduler,
  useSchedulerTopic,
} from './useScheduler.js';
export type { CommandNode, MechanismUse } from './useScheduler.js';
export { SCHEDULER_PROTO_TYPE, decodeSchedulerProto } from '../nt4/SchedulerProto.js';
export type { ProtobufCommand, ProtobufMechanism, ProtobufScheduler } from '../nt4/SchedulerProto.js';

// Commands v2
export { useCommand, useCommandScheduler, useSubsystem } from './useCommands.js';
export type { CommandSchedulerState, CommandState, ScheduledCommand, SubsystemState } from './useCommands.js';

// The robot's state
export { decodeFmsControlData, useDriverStation, useFmsInfo } from './useDriverStation.js';
export type { DriverStationState, FmsInfo, MatchType } from './useDriverStation.js';
export { useAlerts } from './useAlerts.js';
export type { AlertsState } from './useAlerts.js';
export { usePowerDistribution } from './usePowerDistribution.js';
export type { PowerDistributionState } from './usePowerDistribution.js';

// Drivetrains and mechanisms
export { useDifferentialDrive, useMecanumDrive } from './useDrive.js';
export type { DifferentialDriveState, MecanumDriveState } from './useDrive.js';
export { readSwerveDrive, useSwerveDrive } from './useSwerveDrive.js';
export type { SwerveDriveTelemetry } from './useSwerveDrive.js';
export { useMechanism2d, useMechanism2dRoots } from './useMechanism2d.js';
export type { Mechanism2dLine, Mechanism2dRoot, Mechanism2dState } from './useMechanism2d.js';

// Poses and the field
export { toField3dPose, toFieldPose, toPoses2d, toPoses3d, usePose2d, usePose3d, usePoses2d, usePoses3d } from './usePoses.js';
export type { Field3dPose, FieldPose } from './usePoses.js';
export { useField2d, useField3dPoses } from './useField.js';
export type { Field2dObject, Field2dState } from './useField.js';

// Cameras
export { useCamera, useCameras, useCameraStream } from './useCameras.js';
export type { Camera, CameraStream } from './useCameras.js';
export { useMjpgStream } from './useMjpgStream.js';
export type { MjpgStream } from './useMjpgStream.js';

// The robot simulator's devices, over the WPILib 2027 WebSocket (HALSim WS)
export { default as useWpilibWsStore } from '../store/useWpilibWsStore.js';
export type { WpilibWsConnectOptions, WpilibWsDeviceState, WpilibWsState } from '../store/useWpilibWsStore.js';
export { useWpilibWsConnection, useWpilibWsDevice, useWpilibWsDevices, useWpilibWsValue } from './useWpilibWs.js';

// WPILib structs as NetworkTables decodes them, for useNTValue and for components' props
export type * from '../structs.js';
