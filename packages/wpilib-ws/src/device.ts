// A message's `device` is a string. Its form depends on the device type:
//   "3"                  a port, module or device number (AddressableLED, AI, CTREPCM,
//                        DIO, Encoder, Joystick, PWM)
//   ""                   no device (DriverStation, Systemcore); HAL's is "HAL"
//   "name" or "name[2]"  a name and an optional channel (DutyCycle, Gyro)
//   "0,1"                a module and a port (Solenoid)
//   "SparkMax[1]"        a CAN device class and id, optionally with "-input" (CAN*)
//   "name", "name[1]" or "name[1,2]"  a name, index and channel (SimDevice)

/** The `device` string for a named device with an optional channel: "name" or "name[channel]". */
export function namedDeviceId(name: string, channel: number | null = null): string {
  return channel === null ? name : `${name}[${channel}]`;
}

/** The `device` string for a SimDevice: "name", "name[index]" or "name[index,channel]". */
export function simDeviceId(name: string, index: number | null = null, channel: number | null = null): string {
  if (index === null) return name;
  return channel === null ? `${name}[${index}]` : `${name}[${index},${channel}]`;
}

/** The `device` string for a Solenoid: "module,port". */
export function solenoidDeviceId(module: number, port: number): string {
  return `${module},${port}`;
}

/** Splits a Solenoid's "module,port", or returns null if the string isn't one. */
export function parseSolenoidDeviceId(device: string): { module: number; port: number } | null {
  const match = /^([0-9]+),([0-9]+)$/.exec(device);
  return match ? { module: Number.parseInt(match[1], 10), port: Number.parseInt(match[2], 10) } : null;
}

/** Splits "name", "name[1]" or "name[1,2]" into the name and up to two numbers. */
export function parseDeviceId(device: string): { name: string; index: number | null; channel: number | null } {
  const match = /\[([0-9]+)(?:,([0-9]+))?\]/.exec(device);
  if (!match) return { name: device, index: null, channel: null };
  return {
    name: device.slice(0, match.index),
    index: Number.parseInt(match[1], 10),
    channel: match[2] === undefined ? null : Number.parseInt(match[2], 10),
  };
}
