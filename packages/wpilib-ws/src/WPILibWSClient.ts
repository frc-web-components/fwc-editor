import { TypedEventEmitter } from './emitter.js';
import { namedDeviceId, parseDeviceId, simDeviceId } from './device.js';
import {
  isValidWpilibWsMsg,
  type AIPayload,
  type AnyWPILibWSDeviceType,
  type DIOPayload,
  type DriverStationPayload,
  type DutyCyclePayload,
  type EncoderPayload,
  type GyroPayload,
  type JoystickPayload,
  type PayloadOf,
  type PWMPayload,
  type SimDevicePayload,
  type WPILibWSMessage,
} from './messages.js';

export interface WPILibWSClientConfig {
  /** Default "localhost". */
  hostname?: string;
  /** Default 3300, the port of WPILib's halsim_ws_server. */
  port?: number;
  /** Default "/wpilibws". */
  uri?: string;
  /** A full ws:// URL. When set, hostname, port and uri are ignored. */
  url?: string;
  /** Call start() in the constructor. Default false. */
  connectOnCreate?: boolean;
  /** Keep trying to connect after the connection closes or fails, until stop(). Default true. */
  reconnect?: boolean;
  /** Milliseconds between connection attempts. Default 1000. */
  reconnectDelay?: number;
  /** Log every message sent and received. Default false. */
  verbose?: boolean;
  /** The WebSocket class to use. Default: the global WebSocket. */
  WebSocket?: typeof WebSocket;
}

/** The client's events and their listeners' arguments. */
export interface WPILibWSClientEvents {
  /** The connection opened. Fired together with openConnection. */
  ready: () => void;
  openConnection: () => void;
  /** An open connection closed. Not fired for attempts that never connected. */
  closeConnection: (code: number, reason: string) => void;
  /** The WebSocket reported an error, such as a failed connection attempt. */
  error: (event: Event) => void;

  /** Any valid message from the server, including types without their own event. */
  message: (msg: WPILibWSMessage) => void;
  /** A message this client sent to the server. */
  sentMessage: (msg: WPILibWSMessage) => void;

  // Per-type events, as in node-wpilib-ws, for the device types WPILib 2027 still
  // has. For the others (Solenoid, AddressableLED, CAN devices, ...) listen to
  // `message` and narrow it with isMessageOfType.
  analogInEvent: (channel: number, payload: AIPayload) => void;
  dioEvent: (channel: number, payload: DIOPayload) => void;
  driverStationEvent: (payload: DriverStationPayload) => void;
  /** 2027 names DutyCycle devices ("DutyCycleEncoder[1]") instead of numbering them. */
  dutyCycleEvent: (deviceName: string, deviceChannel: number | null, payload: DutyCyclePayload) => void;
  encoderEvent: (channel: number, payload: EncoderPayload) => void;
  gyroEvent: (deviceName: string, deviceChannel: number | null, payload: GyroPayload) => void;
  joystickEvent: (channel: number, payload: JoystickPayload) => void;
  pwmEvent: (channel: number, payload: PWMPayload) => void;
  simDeviceEvent: (
    deviceName: string,
    deviceIndex: number | null,
    deviceChannel: number | null,
    payload: SimDevicePayload,
  ) => void;
}

/**
 * A browser client for the WPILib 2027 WebSocket protocol, such as the robot
 * simulator's halsim_ws_server. Messages from the server fire events; the *UpdateToWpilib
 * methods (or update()) send device inputs to the robot program.
 *
 * ```ts
 * const client = new WPILibWSClient({ hostname: 'localhost' });
 * client.on('pwmEvent', (channel, payload) => console.log(channel, payload['<duty_cycle']));
 * client.start();
 * client.driverStationUpdateToWpilib({ '>robotMode': 2, '>enabled': true, '>new_data': true });
 * ```
 */
export class WPILibWSClient extends TypedEventEmitter<WPILibWSClientEvents> {
  #hostname = 'localhost';
  #port = 3300;
  #uri = '/wpilibws';
  #url?: string;
  #reconnect = true;
  #reconnectDelay = 1000;
  #WebSocket?: typeof WebSocket;

  #ws: WebSocket | null = null;
  #ready = false;
  #started = false;
  #reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  verboseMode = false;

  constructor(config: WPILibWSClientConfig = {}) {
    super();
    this.#applyConfig(config);
    if (config.verbose) this.verboseMode = true;
    if (config.connectOnCreate) this.start();
  }

  /** The URL the client connects to. */
  get url(): string {
    return this.#url ?? `ws://${this.#hostname}:${this.#port}${this.#uri}`;
  }

  /** Whether start() was called and stop() hasn't been since. */
  get isStarted(): boolean {
    return this.#started;
  }

  /** Whether the connection is open. */
  isReady(): boolean {
    return this.#ready;
  }

  /** Resolves once the connection is open. */
  isReadyP(): Promise<void> {
    if (this.#ready) return Promise.resolve();
    return new Promise((resolve) => this.once('ready', resolve));
  }

  /** Connects. Does nothing if already started. */
  start(): void {
    if (this.#started) return;
    this.#started = true;
    this.#open();
  }

  /** Closes the connection and stops reconnecting. */
  stop(): void {
    this.#started = false;
    this.#clearReconnectTimer();
    this.#closeSocket();
  }

  /**
   * Changes where the client connects. If it is started and the URL changed, it
   * reconnects to the new address.
   */
  configure(config: Pick<WPILibWSClientConfig, 'hostname' | 'port' | 'uri' | 'url' | 'reconnect' | 'reconnectDelay'>): void {
    const before = this.url;
    this.#applyConfig(config);
    if (this.#started && this.url !== before) {
      this.#clearReconnectTimer();
      this.#closeSocket();
      this.#open();
    }
  }

  /**
   * Sends a message to the robot program. Returns false, sending nothing, if the
   * connection isn't open.
   */
  sendMessage(msg: WPILibWSMessage): boolean {
    const ws = this.#ws;
    if (!this.#ready || !ws) return false;
    if (this.verboseMode) console.log('WS MSG (to Robot Code): ', msg);
    ws.send(JSON.stringify(msg));
    this.emit('sentMessage', msg);
    return true;
  }

  /** Sends a payload for any device type. `device` is a channel number or a device string. */
  update<T extends AnyWPILibWSDeviceType>(type: T, device: string | number, payload: PayloadOf<T>): boolean {
    return this.sendMessage({ type, device: String(device), data: payload } as WPILibWSMessage);
  }

  // ---- Per-type senders, as in node-wpilib-ws ---------------------------------

  analogInUpdateToWpilib(channel: number, payload: AIPayload): boolean {
    return this.update('AI', channel, payload);
  }

  dioUpdateToWpilib(channel: number, payload: DIOPayload): boolean {
    return this.update('DIO', channel, payload);
  }

  driverStationUpdateToWpilib(payload: DriverStationPayload): boolean {
    return this.update('DriverStation', '', payload);
  }

  dutyCycleUpdateToWpilib(deviceName: string, deviceChannel: number | null, payload: DutyCyclePayload): boolean {
    return this.update('DutyCycle', namedDeviceId(deviceName, deviceChannel), payload);
  }

  encoderUpdateToWpilib(channel: number, payload: EncoderPayload): boolean {
    return this.update('Encoder', channel, payload);
  }

  gyroUpdateToWpilib(deviceName: string, deviceChannel: number | null, payload: GyroPayload): boolean {
    return this.update('Gyro', namedDeviceId(deviceName, deviceChannel), payload);
  }

  joystickUpdateToWpilib(joystickNum: number, payload: JoystickPayload): boolean {
    return this.update('Joystick', joystickNum, payload);
  }

  pwmUpdateToWpilib(channel: number, payload: PWMPayload): boolean {
    return this.update('PWM', channel, payload);
  }

  simDeviceUpdateToWpilib(
    deviceName: string,
    deviceIndex: number | null,
    deviceChannel: number | null,
    payload: SimDevicePayload,
  ): boolean {
    return this.update('SimDevice', simDeviceId(deviceName, deviceIndex, deviceChannel), payload);
  }

  // ---- Connection -------------------------------------------------------------

  #applyConfig(config: WPILibWSClientConfig): void {
    if (config.hostname !== undefined) this.#hostname = config.hostname;
    if (config.port !== undefined) this.#port = config.port;
    if (config.uri !== undefined) this.#uri = config.uri;
    if ('url' in config) this.#url = config.url || undefined;
    if (config.reconnect !== undefined) this.#reconnect = config.reconnect;
    if (config.reconnectDelay !== undefined) this.#reconnectDelay = config.reconnectDelay;
    if (config.WebSocket !== undefined) this.#WebSocket = config.WebSocket;
  }

  #open(): void {
    const WS = this.#WebSocket ?? globalThis.WebSocket;
    if (!WS) throw new Error('WPILibWSClient: no WebSocket implementation. Pass one as config.WebSocket.');

    let ws: WebSocket;
    try {
      ws = new WS(this.url);
    } catch (err) {
      // A malformed URL throws instead of firing an error event.
      console.error('WPILibWSClient:', err);
      this.#started = false;
      return;
    }
    this.#ws = ws;

    // Each handler ignores sockets that have since been replaced or closed by stop().
    ws.addEventListener('open', () => {
      if (ws !== this.#ws) return;
      this.#ready = true;
      this.emit('ready');
      this.emit('openConnection');
    });

    ws.addEventListener('close', (event: CloseEvent) => {
      this.#socketGone(ws, event.code, event.reason);
    });

    // Browsers fire close after error, but not every WebSocket implementation does
    // (Node's doesn't for a failed handshake), so an error also ends the socket.
    ws.addEventListener('error', (event: Event) => {
      if (ws !== this.#ws) return;
      this.emit('error', event);
      this.#socketGone(ws, 1006, '');
      ws.close();
    });

    ws.addEventListener('message', (event: MessageEvent) => {
      if (ws !== this.#ws) return;
      this.#handleRaw(event.data);
    });
  }

  /** The socket closed or failed. Runs once per socket; later calls for it do nothing. */
  #socketGone(ws: WebSocket, code: number, reason: string): void {
    if (ws !== this.#ws) return;
    this.#ws = null;
    const wasReady = this.#ready;
    this.#ready = false;
    if (wasReady) this.emit('closeConnection', code, reason);
    this.#scheduleReconnect();
  }

  #closeSocket(): void {
    const ws = this.#ws;
    if (!ws) return;
    this.#ws = null;
    const wasReady = this.#ready;
    this.#ready = false;
    ws.close();
    if (wasReady) this.emit('closeConnection', 1000, '');
  }

  #scheduleReconnect(): void {
    if (!this.#started || !this.#reconnect) {
      this.#started = false;
      return;
    }
    this.#clearReconnectTimer();
    this.#reconnectTimer = setTimeout(() => {
      this.#reconnectTimer = null;
      if (this.#started && !this.#ws) this.#open();
    }, this.#reconnectDelay);
  }

  #clearReconnectTimer(): void {
    if (this.#reconnectTimer !== null) {
      clearTimeout(this.#reconnectTimer);
      this.#reconnectTimer = null;
    }
  }

  // ---- Incoming messages ------------------------------------------------------

  #handleRaw(data: unknown): void {
    if (typeof data !== 'string') return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(data);
    } catch {
      if (this.verboseMode) console.log('Problem parsing JSON: ', data);
      return;
    }
    if (!isValidWpilibWsMsg(parsed)) {
      if (this.verboseMode) console.log('Invalid WS message: ', parsed);
      return;
    }
    this.#handleMessage(parsed as WPILibWSMessage);
  }

  #handleMessage(msg: WPILibWSMessage): void {
    if (this.verboseMode) console.log('WS MSG (from Robot Code): ', msg);
    this.emit('message', msg);

    const channel = Number.parseInt(msg.device, 10);
    const hasChannel = !Number.isNaN(channel);

    switch (msg.type) {
      case 'AI':
        if (hasChannel) this.emit('analogInEvent', channel, msg.data as AIPayload);
        break;
      case 'DIO':
        if (hasChannel) this.emit('dioEvent', channel, msg.data as DIOPayload);
        break;
      case 'DriverStation':
        this.emit('driverStationEvent', msg.data as DriverStationPayload);
        break;
      case 'DutyCycle': {
        const { name, index } = parseDeviceId(msg.device);
        this.emit('dutyCycleEvent', name, index, msg.data as DutyCyclePayload);
        break;
      }
      case 'Encoder':
        if (hasChannel) this.emit('encoderEvent', channel, msg.data as EncoderPayload);
        break;
      case 'Gyro': {
        const { name, index } = parseDeviceId(msg.device);
        this.emit('gyroEvent', name, index, msg.data as GyroPayload);
        break;
      }
      case 'Joystick':
        if (hasChannel) this.emit('joystickEvent', channel, msg.data as JoystickPayload);
        break;
      case 'PWM':
        if (hasChannel) this.emit('pwmEvent', channel, msg.data as PWMPayload);
        break;
      case 'SimDevice': {
        const { name, index, channel: simChannel } = parseDeviceId(msg.device);
        this.emit('simDeviceEvent', name, index, simChannel, msg.data as SimDevicePayload);
        break;
      }
    }
  }
}

export default WPILibWSClient;
