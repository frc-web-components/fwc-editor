// NetworkTables 4 and React building blocks for FRC robot dashboards.

// The hooks that connect components to a robot, with the stores they read. They're also in
// '@frc-web-components/react/hooks', without the components.
export * from './hooks/index.js';

// The NT4 client underneath the store.
export { NT4Provider } from './nt4/NT4Provider.js';
export { default as SourceProvider } from './nt4/SourceProvider.js';
export type { SourceProviderEventEmitter } from './nt4/SourceProvider.js';
export { NT4_Client, NT4_Topic } from './nt4/client/NT4.js';
export { getRobotAddress, getRobotAddresses, getRobotAddressesFromTeamNumber } from './nt4/client/utils.js';
export { default as StructDecoder } from './nt4/StructDecoder.js';
// ProtoDecoder is in '@frc-web-components/react/proto', so apps that don't
// decode protobuf topics never load protobufjs.
export type { PropertyType } from './nt4/types.js';

// The WPILib 2027 WebSocket (HALSim WS) client, for the robot simulator's halsim_ws_server.
export {
  isMessageOfType,
  namedDeviceId,
  simDeviceId,
  solenoidDeviceId,
  WPILibWSClient,
} from '@frc-web-components/wpilib-ws';
export type {
  AddressableLEDPayload,
  AIPayload,
  AnyWPILibWSDeviceType,
  CANAccelPayload,
  CANAInPayload,
  CANDIOPayload,
  CANDutyCyclePayload,
  CANEncoderPayload,
  CANGyroPayload,
  CANMotorPayload,
  CTREPCMPayload,
  DIOPayload,
  DriverStationPayload,
  DutyCyclePayload,
  EncoderPayload,
  GyroPayload,
  HALPayload,
  JoystickPayload,
  LEDColor,
  OpModeInfo,
  PayloadOf,
  PWMPayload,
  RobotMode,
  SimDevicePayload,
  SolenoidPayload,
  SystemcorePayload,
  WPILibWSClientConfig,
  WPILibWSClientEvents,
  WPILibWSDeviceType,
  WPILibWSMessage,
  WPILibWSPayloads,
} from '@frc-web-components/wpilib-ws';

// Dashboard components. The 3D field is in '@frc-web-components/react/field3d',
// so apps that don't use it never load three.js.
export * from './components/index.js';
