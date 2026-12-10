// NetworkTables 4 and React building blocks for FRC robot dashboards.

// The NetworkTables store and the hooks that read it.
export { default as useNt4Store } from './store/useNt4Store.js';
export type { Nt4State, TopicState } from './store/useNt4Store.js';
export { useNTConnection, useNTKeyExists, useNTKeys, useNTValue } from './store/useNetworktables.js';

// Which robot to connect to: a simulator or a robot by team number.
export { addressFor, parseTeamNumber, useConnectionSettings } from './store/useConnectionSettings.js';
export type { ConnectionMode, ConnectionSettings } from './store/useConnectionSettings.js';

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

// The WPILib 2027 WebSocket (HALSim WS) store and hooks, for the robot simulator's
// halsim_ws_server. The client is @frc-web-components/wpilib-ws.
export { default as useWpilibWsStore } from './store/useWpilibWsStore.js';
export type { WpilibWsConnectOptions, WpilibWsDeviceState, WpilibWsState } from './store/useWpilibWsStore.js';
export {
  useWpilibWsConnection,
  useWpilibWsDevice,
  useWpilibWsDevices,
  useWpilibWsValue,
} from './store/useWpilibWs.js';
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
