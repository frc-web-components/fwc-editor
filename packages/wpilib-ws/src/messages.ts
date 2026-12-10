// The WPILib WebSocket (HALSim WS) protocol: one JSON message per device update,
// `{ type, device, data }`. The types follow WPILib 2027 (Systemcore): what the
// providers in allwpilib main's simulation/halsim_ws_core send and accept, which
// differs in places from that folder's doc/hardware_ws_api.md. The 2026 and earlier
// protocol differs (it has RoboRIO, Relay, dPWM, Accel and AO, and other PWM,
// Encoder, Joystick and DriverStation fields) and isn't described here. The base
// came from node-wpilib-ws's generated wpilib-ws-proto-messages.ts.
//
// Payload keys carry their direction in a prefix:
//   "<"  robot code -> client (outputs of the robot program)
//   ">"  client -> robot code (inputs to the robot program)
//   "<>" both ways
// Every field is optional: a message carries only the fields that changed. When a
// device is removed, the robot program sends it with "<init": false.

// ---- Systemcore hardware -------------------------------------------------------

/** One LED's color, each component 0-255. */
export interface LEDColor {
  r: number;
  g: number;
  b: number;
}

/** An addressable LED strip. Device: its channel. Sent only; the server ignores writes. */
export const AddressableLEDDeviceType = 'AddressableLED';
export interface AddressableLEDPayload {
  /** If the LED strip is initialized in robot code */
  '<init'?: boolean;
  /** Where the strip starts in the LED buffer */
  '<start'?: number;
  /** Number of LEDs */
  '<length'?: number;
  /** One color per LED */
  '<data'?: LEDColor[];
}

/** Analog input. Device: the port index. */
export const AIDeviceType = 'AI';
export interface AIPayload {
  /** If the analog input is initialized in robot code */
  '<init'?: boolean;
  /** Input voltage. Writable: set it to drive an AnalogInput */
  '>voltage'?: number;
}

/** A CTRE Pneumatics Control Module. Device: the module number. Sent only. */
export const CTREPCMDeviceType = 'CTREPCM';
export interface CTREPCMPayload {
  /** If the PCM is initialized in robot code */
  '<init'?: boolean;
  /** True if the compressor is running */
  '>on'?: boolean;
  /** True if closed-loop control is enabled */
  '<closed_loop'?: boolean;
  /** Pressure switch value */
  '>pressure_switch'?: boolean;
  /** Compressor current draw in amps */
  '>current'?: number;
}

/** Digital IO. Device: the port index. */
export const DIODeviceType = 'DIO';
export interface DIOPayload {
  /** If the DIO is initialized in robot code */
  '<init'?: boolean;
  /** True if input, false if output */
  '<input'?: boolean;
  /** Input or output state. Writable: set it to drive a DigitalInput */
  '<>value'?: boolean;
}

/** A driver station mode: 0 unknown, 1 autonomous, 2 teleoperated, 3 utility (test). */
export type RobotMode = 0 | 1 | 2 | 3;

/** An OpMode the robot program registered. */
export interface OpModeInfo {
  /** A 64-bit integer, as a decimal string */
  id: string;
  name: string;
  group: string;
  description: string;
  /** The mode this OpMode runs in */
  robotMode: RobotMode;
}

/**
 * The driver station. Device: always "". The robot program only reads new
 * driver station and joystick values when a message has '>new_data' (any value).
 * The server ignores driver station and joystick messages while a real driver
 * station is connected to the simulator.
 */
export const DriverStationDeviceType = 'DriverStation';
export interface DriverStationPayload {
  /** One shot. If set to true in a message, notifies robot code that new DS and joystick data is available */
  '>new_data'?: boolean;
  /** True to enable the robot program */
  '>enabled'?: boolean;
  /** The mode, independent of whether the robot is enabled */
  '>robotMode'?: RobotMode;
  /** Sent only, along with '>robotMode': true in autonomous. The server ignores it; set '>robotMode' instead. */
  '>autonomous'?: boolean;
  /** Sent only, along with '>robotMode': true in utility (test) mode. The server ignores it; set '>robotMode' instead. */
  '>test'?: boolean;
  /**
   * The selected OpMode's id from '<opModes'; "0" or "" for none. The robot
   * program combines it with '>robotMode', so pick an OpMode of that mode.
   */
  '>opMode'?: string;
  /** The OpModes the robot program registered */
  '<opModes'?: OpModeInfo[];
  /** True to emergency stop (no motor outputs) */
  '>estop'?: boolean;
  /** True if the DS is connected to a Field Management System (FMS) */
  '>fms'?: boolean;
  /** True if a DS application is connected */
  '>ds'?: boolean;
  /** Station color and number. The server sends "unknown" when none is set, but only accepts the other six. */
  '>station'?: 'red1' | 'red2' | 'red3' | 'blue1' | 'blue2' | 'blue3' | 'unknown';
  /** Match time countdown, in seconds, for each match period (e.g. for a 15 second period, starts at 15 and counts down to 0). If not in a match, -1 */
  '>match_time'?: number;
  /** Game-specific data; arbitrary string contents. Accepted, but the server doesn't send it */
  '>game_data'?: string;
}

/**
 * Duty cycle inputs, commonly used for absolute encoders. The position is
 * accumulated over multiple rotations. Device: a name such as "DutyCycleEncoder[1]".
 *
 * This and Gyro are SimDevices named "DutyCycle:..." or "Gyro:...": the server
 * sends those under the name's type, and their fields are whatever the device
 * creates, so devices may differ from the fields listed here. The CAN types
 * arrive the same way.
 */
export const DutyCycleDeviceType = 'DutyCycle';
export interface DutyCyclePayload {
  /** True if the encoder is connected */
  '>connected'?: boolean;
  /** The position in rotations */
  '>position'?: number;
}

/** Relative encoder. Device: its index. '>count' and '>rate' are writable. */
export const EncoderDeviceType = 'Encoder';
export interface EncoderPayload {
  /** If encoder is initialized in robot code */
  '<init'?: boolean;
  /** Digital channel for 'A' phase */
  '<channel_a'?: number;
  /** Digital channel for 'B' phase */
  '<channel_b'?: number;
  /** True to invert the direction */
  '<reverse_direction'?: boolean;
  /** Accumulated count (pulses) */
  '>count'?: number;
  /** Rate in distance units per second */
  '>rate'?: number;
}

/**
 * A single axis or 3-axis gyro. Single axis gyros only use the X angle.
 * Device: a name such as "ADXRS450[1]".
 */
export const GyroDeviceType = 'Gyro';
export interface GyroPayload {
  /** If gyro is initialized in robot code */
  '<init'?: boolean;
  /** Gyro range in degrees/second (optional) */
  '<range'?: number;
  /** True if the gyro is connected */
  '>connected'?: boolean;
  /** X-axis angle in degrees */
  '>angle_x'?: number;
  /** Y-axis angle in degrees */
  '>angle_y'?: number;
  /** Z-axis angle in degrees */
  '>angle_z'?: number;
  /** X-axis angular rate of change in degrees/second */
  '>rate_x'?: number;
  /** Y-axis angular rate of change in degrees/second */
  '>rate_y'?: number;
  /** Z-axis angular rate of change in degrees/second */
  '>rate_z'?: number;
}

/** HAL timing, only in XRP mode. Device: "HAL". Send one of the two fields per message. */
export const HALDeviceType = 'HAL';
export interface HALPayload {
  /** Sent before the periodic simulation functions run */
  '>sim_periodic_before'?: boolean;
  /** Sent after the periodic simulation functions run */
  '>sim_periodic_after'?: boolean;
}

/**
 * Joystick data is an input to the robot program. Device: the joystick number,
 * 0 to 5. Up to 12 axes, 8 POVs and 64 buttons. The robot program only sees it
 * after a DriverStation message with '>new_data'.
 */
export const JoystickDeviceType = 'Joystick';
export interface JoystickPayload {
  /** One array element per axis; value is -1 to 1 range */
  '>axes'?: number[];
  /** One array element per POV; value is angle in degrees of the POV (e.g. 0, 90, 315) if pressed, or -1 if the POV is not pressed */
  '>povs'?: number[];
  /** One array element per button; true if button is pressed, false if button is released */
  '>buttons'?: boolean[];
  /** Left rumble. Sent as a whole number, so 0 unless rumble is full */
  '<rumble_left'?: number;
  /** Right rumble. Sent as a whole number, so 0 unless rumble is full */
  '<rumble_right'?: number;
  /** LED color as 0xRRGGBB */
  '<leds'?: number;
}

/**
 * A PWM output. Device: the port index. Sent only. It carries the pulse width,
 * not the motor output: a PWMMotorController reports that as a SimDevice,
 * "PWMMotorController[<channel>]", with the field '<Throttle' (-1 to 1).
 */
export const PWMDeviceType = 'PWM';
export interface PWMPayload {
  /** If PWM is initialized in robot code */
  '<init'?: boolean;
  /** Pulse time in microseconds */
  '<raw'?: number;
  /** Scales the PWM signal by squelching outputs with a 2-bit mask */
  '<output_period'?: number;
}

/**
 * A solenoid. Device: "module,port", such as "0,1" (see solenoidDeviceId). Sent
 * only, for every port of every module, whether robot code uses it or not.
 */
export const SolenoidDeviceType = 'Solenoid';
export interface SolenoidPayload {
  /** The solenoid's state */
  '<output'?: boolean;
}

/** The Systemcore controller. Device: always "". */
export const SystemcoreDeviceType = 'Systemcore';
export interface SystemcorePayload {
  /** Vin rail voltage */
  '>vin_voltage'?: number;
  /** 3.3V rail voltage */
  '>3v3_voltage'?: number;
  /** 3.3V rail current */
  '>3v3_current'?: number;
  /** True if 3.3V rail active, false if inactive */
  '>3v3_active'?: boolean;
  /** Number of faults on 3.3V rail */
  '>3v3_faults'?: number;
}

/**
 * A SimDevice. Device: its name, generally "Name[index]". Its fields are whatever
 * the device creates, prefixed by direction: an output "Throttle" is '<Throttle'.
 * Fields are writable.
 */
export const SimDeviceType = 'SimDevice';
export interface SimDevicePayload {
  [key: string]: unknown;
}

// ---- CAN devices ----------------------------------------------------------------
// Device: the vendor's device class and CAN id, such as "SparkMax[1]". A device
// with several inputs of one kind may add "-" and the input's name or number.

/** A CAN motor controller. */
export const CANMotorDeviceType = 'CANMotor';
export interface CANMotorPayload {
  /** Percent output, -1 to 1 */
  '<percentOutput'?: number;
  /** True to brake, false to coast, when |percentOutput| is under the neutral deadband */
  '<brakeMode'?: boolean;
  /** The neutral deadband, 0 to 1 */
  '<neutralDeadband'?: number;
  /** Supply current in amps. Send this or '>motorCurrent', not both */
  '>supplyCurrent'?: number;
  /** Motor current in amps. Send this or '>supplyCurrent', not both */
  '>motorCurrent'?: number;
  /** Bus voltage; 0 if not simulated */
  '>busVoltage'?: number;
}

/** A CAN relative encoder (typically quadrature). Use CANDutyCycle for absolute encoders. */
export const CANEncoderDeviceType = 'CANEncoder';
export interface CANEncoderPayload {
  /** Relative position in rotations */
  '>position'?: number;
  /** Velocity in rotations per second */
  '>velocity'?: number;
}

/** A CAN gyro. Same fields as Gyro. */
export const CANGyroDeviceType = 'CANGyro';
export type CANGyroPayload = GyroPayload;

/** A CAN accelerometer. */
export const CANAccelDeviceType = 'CANAccel';
export interface CANAccelPayload {
  /** If the accelerometer is initialized in robot code */
  '<init'?: boolean;
  /** Desired range in Gs */
  '<range'?: number;
  /** X-axis acceleration in Gs */
  '>x'?: number;
  /** Y-axis acceleration in Gs */
  '>y'?: number;
  /** Z-axis acceleration in Gs */
  '>z'?: number;
}

/** A CAN device's analog input. Same fields as AI. */
export const CANAInDeviceType = 'CANAIn';
export type CANAInPayload = AIPayload;

/** A CAN device's digital IO, commonly a limit switch. Same fields as DIO. */
export const CANDIODeviceType = 'CANDIO';
export type CANDIOPayload = DIOPayload;

/** A CAN device's duty cycle input, such as an absolute encoder. Same fields as DutyCycle. */
export const CANDutyCycleDeviceType = 'CANDutyCycle';
export type CANDutyCyclePayload = DutyCyclePayload;

// ---- Messages -------------------------------------------------------------------

/** The payload of each device type this package knows about, by type. */
export interface WPILibWSPayloads {
  AddressableLED: AddressableLEDPayload;
  AI: AIPayload;
  CANAccel: CANAccelPayload;
  CANAIn: CANAInPayload;
  CANDIO: CANDIOPayload;
  CANDutyCycle: CANDutyCyclePayload;
  CANEncoder: CANEncoderPayload;
  CANGyro: CANGyroPayload;
  CANMotor: CANMotorPayload;
  CTREPCM: CTREPCMPayload;
  DIO: DIOPayload;
  DriverStation: DriverStationPayload;
  DutyCycle: DutyCyclePayload;
  Encoder: EncoderPayload;
  Gyro: GyroPayload;
  HAL: HALPayload;
  Joystick: JoystickPayload;
  PWM: PWMPayload;
  SimDevice: SimDevicePayload;
  Solenoid: SolenoidPayload;
  Systemcore: SystemcorePayload;
}

/** A device type this package has a payload type for. */
export type WPILibWSDeviceType = keyof WPILibWSPayloads;

/**
 * A device type: a known one, or any other string. Servers can send types this
 * package doesn't describe (vendor ones, or the 2026 protocol's); they still arrive as
 * messages. `string & {}` keeps editor autocomplete for the known ones.
 */
export type AnyWPILibWSDeviceType = WPILibWSDeviceType | (string & {});

/** The payload of a device type: its known shape, or a plain object for unknown types. */
export type PayloadOf<T extends string> = T extends WPILibWSDeviceType
  ? WPILibWSPayloads[T]
  : Record<string, unknown>;

/**
 * A protocol message. Comparing `type` doesn't narrow `data`, since any string is
 * a valid type; use isMessageOfType for that.
 */
export type WPILibWSMessage<T extends string = AnyWPILibWSDeviceType> = {
  type: T;
  device: string;
  data: PayloadOf<T>;
};

/**
 * Whether a message is of a device type, narrowing its `data`:
 *
 * ```ts
 * client.on('message', (msg) => {
 *   if (isMessageOfType(msg, 'Solenoid')) console.log(msg.device, msg.data['<output']);
 * });
 * ```
 */
export function isMessageOfType<T extends AnyWPILibWSDeviceType>(
  msg: WPILibWSMessage,
  type: T,
): msg is WPILibWSMessage<T> {
  return msg.type === type;
}

/** The message envelope, untyped, as in node-wpilib-ws. */
export interface IWpilibWsMsg {
  type: string;
  device: string;
  data: Record<string, unknown>;
}

/** Whether a parsed JSON value has the shape of a protocol message. */
export function isValidWpilibWsMsg(msg: unknown): msg is IWpilibWsMsg {
  if (typeof msg !== 'object' || msg === null) return false;
  const m = msg as Record<string, unknown>;
  return (
    typeof m.type === 'string' &&
    typeof m.device === 'string' &&
    typeof m.data === 'object' &&
    m.data !== null &&
    !Array.isArray(m.data)
  );
}
