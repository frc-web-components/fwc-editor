// Decodes the WPILib commands v3 scheduler's protobuf telemetry (wpi.proto.ProtobufScheduler)
// without protobufjs. The schema is small and fixed, so it's read field by field here,
// which keeps it in the main entry point. The field numbers are from
// allwpilib/commandsv3/src/main/proto/protobuf_commands.proto.

/** The NetworkTables type of a topic holding a commands v3 scheduler. */
export const SCHEDULER_PROTO_TYPE = 'proto:wpi.proto.ProtobufScheduler';

/** A mechanism, as a commands v3 scheduler reports it (wpi.proto.ProtobufMechanism). */
export interface ProtobufMechanism {
  name: string;
}

/** A command, as a commands v3 scheduler reports it (wpi.proto.ProtobufCommand). */
export interface ProtobufCommand {
  /** Unique to each run of a command: running the same command again gives it a new id. */
  id: number;
  /** The id of the command that started this one. Missing for commands with no parent. */
  parentId?: number;
  name: string;
  /** Higher priorities interrupt lower ones. Mechanisms' idle commands have the lowest, -2147483648. */
  priority: number;
  /** The mechanisms the command requires. */
  requirements: ProtobufMechanism[];
  /** How long the command took in the scheduler's last run, in milliseconds. Only for running commands. */
  lastTimeMs?: number;
  /** How long the command has taken over all its runs so far, in milliseconds. Only for running commands. */
  totalTimeMs?: number;
  /** Whether this is the default command of the mechanism it requires. */
  isDefaultCommand?: boolean;
}

/** A snapshot of a commands v3 scheduler (wpi.proto.ProtobufScheduler). */
export interface ProtobufScheduler {
  /** Commands scheduled but not started yet. Usually empty: they start in the same run they're queued. */
  queuedCommands: ProtobufCommand[];
  /** The running commands, in the order they were scheduled. A parent comes before its children. */
  runningCommands: ProtobufCommand[];
  /** How long the scheduler's last run took, in milliseconds. */
  lastTimeMs: number;
}

class Reader {
  pos = 0;
  constructor(
    readonly bytes: Uint8Array,
    readonly end = bytes.length,
  ) {}

  /** The low 32 bits of a varint, as an unsigned number. Longer varints are read to their end. */
  varint(): number {
    let result = 0;
    for (let shift = 0; ; shift += 7) {
      if (this.pos >= this.end) throw new Error('Truncated varint');
      const byte = this.bytes[this.pos++];
      if (shift < 28) result |= (byte & 0x7f) << shift;
      else if (shift === 28) result |= (byte & 0x0f) << 28;
      if (!(byte & 0x80)) return result >>> 0;
      if (shift > 63) throw new Error('Varint too long');
    }
  }

  double(): number {
    if (this.pos + 8 > this.end) throw new Error('Truncated double');
    const value = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.pos, 8).getFloat64(0, true);
    this.pos += 8;
    return value;
  }

  /** A length-delimited field's contents, as a reader limited to them. */
  sub(): Reader {
    const length = this.varint();
    if (this.pos + length > this.end) throw new Error('Truncated field');
    const reader = new Reader(this.bytes, this.pos + length);
    reader.pos = this.pos;
    this.pos += length;
    return reader;
  }

  string(): string {
    const sub = this.sub();
    return new TextDecoder().decode(this.bytes.subarray(sub.pos, sub.end));
  }

  skip(wireType: number) {
    if (wireType === 0) this.varint();
    else if (wireType === 1) this.pos += 8;
    else if (wireType === 2) this.sub();
    else if (wireType === 5) this.pos += 4;
    else throw new Error(`Unsupported wire type ${wireType}`);
  }

  /** Calls `field` with each field's number and wire type, until the end. */
  fields(field: (number: number, wireType: number) => boolean | void) {
    while (this.pos < this.end) {
      const tag = this.varint();
      const wireType = tag & 7;
      if (!field(tag >>> 3, wireType)) this.skip(wireType);
    }
  }
}

function readMechanism(r: Reader): ProtobufMechanism {
  const mechanism: ProtobufMechanism = { name: '' };
  r.fields((n, w) => {
    if (n === 1 && w === 2) mechanism.name = r.string();
    else return false;
    return true;
  });
  return mechanism;
}

function readCommand(r: Reader): ProtobufCommand {
  const command: ProtobufCommand = { id: 0, name: '', priority: 0, requirements: [] };
  r.fields((n, w) => {
    if (n === 1 && w === 0) command.id = r.varint();
    else if (n === 2 && w === 0) command.parentId = r.varint();
    else if (n === 3 && w === 2) command.name = r.string();
    // int32: negative values are sent as 64-bit varints, whose low 32 bits are the value.
    else if (n === 4 && w === 0) command.priority = r.varint() | 0;
    else if (n === 5 && w === 2) command.requirements.push(readMechanism(r.sub()));
    else if (n === 6 && w === 1) command.lastTimeMs = r.double();
    else if (n === 7 && w === 1) command.totalTimeMs = r.double();
    else if (n === 8 && w === 0) command.isDefaultCommand = r.varint() !== 0;
    else return false;
    return true;
  });
  return command;
}

/** Decodes a wpi.proto.ProtobufScheduler message, as a commands v3 scheduler publishes it. */
export function decodeSchedulerProto(bytes: Uint8Array): ProtobufScheduler {
  const r = new Reader(bytes);
  const scheduler: ProtobufScheduler = { queuedCommands: [], runningCommands: [], lastTimeMs: 0 };
  r.fields((n, w) => {
    if (n === 1 && w === 2) scheduler.queuedCommands.push(readCommand(r.sub()));
    else if (n === 2 && w === 2) scheduler.runningCommands.push(readCommand(r.sub()));
    else if (n === 3 && w === 1) scheduler.lastTimeMs = r.double();
    else return false;
    return true;
  });
  return scheduler;
}
