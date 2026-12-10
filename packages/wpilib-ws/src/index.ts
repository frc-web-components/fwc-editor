// A browser client for the WPILib WebSocket protocol (HALSim WS), ported from
// node-wpilib-ws. Client only: no server.

export { WPILibWSClient } from './WPILibWSClient.js';
export type { WPILibWSClientConfig, WPILibWSClientEvents } from './WPILibWSClient.js';

export * from './messages.js';
// The protocol module as a namespace, as node-wpilib-ws exports it.
export * as WPILibWSMessages from './messages.js';

export { namedDeviceId, parseDeviceId, parseSolenoidDeviceId, simDeviceId, solenoidDeviceId } from './device.js';
export { TypedEventEmitter } from './emitter.js';
export type { EventMap } from './emitter.js';
