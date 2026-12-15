import StructDecoder from './StructDecoder.js';
import { SCHEDULER_PROTO_TYPE, decodeSchedulerProto } from './SchedulerProto.js';
import SourceProvider from './SourceProvider.js';
import { NT4_Client, NT4_Topic } from './client/NT4.js';
import { getRobotAddress } from './client/utils.js';

const basicTypes = [
  'boolean',
  'int',
  'float',
  'double',
  'string',
  'boolean[]',
  'int[]',
  'float[]',
  'double[]',
  'string[]',
];

export class NT4Provider extends SourceProvider {
  #nt4!: NT4_Client;
  #structDecoder = new StructDecoder();
  static STRUCT_PREFIX = 'struct:';
  #topics: Record<string, NT4_Topic> = {};
  /** Each topic's latest struct value that came before its schema, to decode once that arrives. */
  #undecoded = new Map<string, { topic: NT4_Topic; value: Uint8Array }>();
  /**
   * The latest value sent to each topic the server hasn't announced yet. The server
   * doesn't send a client's own values back, so they're kept until it announces the topic.
   */
  #unannounced = new Map<string, unknown>();
  /** The address connected to, or undefined after disconnect(). */
  #address?: string;
  #isConnected = false;
  #subscriptions = new Map<string, number>();
  #isEditing = true;
  #subscribeAllId?: number;

  constructor() {
    // Hands received values to the store 60 times a second.
    super(1000 / 60);
    this.connect('localhost');
  }

  connect(address: string) {
    if (address === this.#address) {
      return;
    }
    this.#nt4?.clearAllSubscriptions();
    this.#nt4?.disconnect();
    this.#isConnected = false;
    this.#address = address;
    this.#undecoded.clear();
    this.#unannounced.clear();
    this.#updateConnectionStatus();

    const client = new NT4_Client(
      getRobotAddress(address),
      'FRC Web Components',
      (topic: NT4_Topic) => {
        const known = this.#topics[topic.name];
        this.#topics[topic.name] = topic;
        // WPILib 2027's server announces a topic again when this client publishes to it.
        // The value it has is still good then.
        if (known?.type !== topic.type) {
          this.update(topic.name, this.#unannounced.get(topic.name), topic.type);
        }
        this.#unannounced.delete(topic.name);
      },
      (topic: NT4_Topic) => {
        delete this.#topics[topic.name];
        this.#undecoded.delete(topic.name);
      },
      (topic: NT4_Topic, _: number, value: unknown) => {
        if (topic.type === 'structschema') {
          this.#addStructSchema(topic, value as Uint8Array);
        } else if (basicTypes.includes(topic.type)) {
          this.update(topic.name, value, topic.type);
        } else if (topic.type === 'json') {
          if (typeof value === 'string') {
            try {
              const json = JSON.parse(value);
              this.update(topic.name, json, topic.type);
            } catch {
              console.warn(`Could not parse json for "${topic.name}"`);
            }
          } else {
            console.warn(
              'Expected a string value for "' + topic.name + '" but got:',
              value,
            );
          }
        } else {
          this.#handleRawData(topic, value);
        }
      },
      () => {
        if (client === this.#nt4) {
          this.#isConnected = true;
          // The server announces its topics again, and never got what was sent before this.
          this.#topics = {};
          this.#unannounced.clear();
          this.#updateConnectionStatus();
        }
      },
      () => {
        if (client === this.#nt4) {
          this.#isConnected = false;
          this.#updateConnectionStatus();
        }
      },
    );

    this.#nt4 = client;
    this.#nt4.connect();
    this.setEditing(this.#isEditing);
    const subscriptions = new Set([...this.#subscriptions.keys()]);
    this.#subscriptions = new Map();
    this.setSubscriptions(subscriptions);
  }

  /**
   * Closes the connection. connect() opens it again, even to the same address. This
   * replaces SourceProvider.disconnect, which stops the timer that hands received
   * values to listeners, so nothing received after it would ever arrive.
   */
  override disconnect() {
    if (this.#address === undefined) return;
    this.#nt4.clearAllSubscriptions();
    this.#nt4.disconnect();
    this.#isConnected = false;
    this.#updateConnectionStatus();
    this.#address = undefined;
  }

  #updateConnectionStatus() {
    this.setConnectionStatus(
      this.#isConnected,
      `NetworkTables (${this.#address})`,
    );
  }

  #handleRawData(topic: NT4_Topic, value: unknown) {
    if (value instanceof Uint8Array) {
      if (topic.type.startsWith(NT4Provider.STRUCT_PREFIX)) {
        let schemaType = topic.type.split(NT4Provider.STRUCT_PREFIX)[1];

        const isArray = schemaType.endsWith('[]');

        if (isArray) {
          schemaType = schemaType.slice(0, -2);
        }
        try {
          const decodedData = isArray
            ? this.#structDecoder.decodeArray(schemaType, value)
            : this.#structDecoder.decode(schemaType, value);
          this.update(
            topic.name,
            decodedData.data,
            topic.type,
          );
          this.#undecoded.delete(topic.name);
        } catch {
          // A value that's only published once, such as a tunable's, never comes again.
          this.#undecoded.set(topic.name, { topic, value });
        }
      } else if (topic.type === SCHEDULER_PROTO_TYPE) {
        // The commands v3 scheduler. Other protobuf types aren't decoded yet.
        try {
          this.update(topic.name, decodeSchedulerProto(value), topic.type);
        } catch {
          console.warn(`Could not decode the scheduler in "${topic.name}"`);
        }
      }
      // else if (topic.type.startsWith(PROTO_PREFIX)) {
      //   let schemaType = topic.type.split(PROTO_PREFIX)[1];
      //   this.log?.putProto(key, timestamp, value, schemaType);
      // } else {
      //   this.log?.putRaw(key, timestamp, value);
      //   if (CustomSchemas.has(topic.type)) {
      //     try {
      //       CustomSchemas.get(topic.type)!(this.log, key, timestamp, value);
      //     } catch {
      //       console.error('Failed to decode custom schema "' + topic.type + '"');
      //     }
      //     this.log.setGeneratedParent(key);
      //   }
      // }
      // updated = true;
    } else {
      console.warn(
        'Expected a raw value for "' + topic.name + '" but got:',
        value,
      );
    }
  }

  #addStructSchema(topic: NT4_Topic, value: Uint8Array) {
    // Check for struct schema
    const { name } = topic;
    if (name.includes('/.schema/' + NT4Provider.STRUCT_PREFIX)) {
      this.#structDecoder.addSchema(
        name.split(NT4Provider.STRUCT_PREFIX)[1],
        value,
      );
      const { schemas } = this.#structDecoder.toSerialized();
      Object.entries(schemas).forEach(([name, schema]) => {
        this.update(
          `/.schema/${NT4Provider.STRUCT_PREFIX}${name}`,
          schema,
          'structschema',
        );
      });

      const undecoded = [...this.#undecoded.values()];
      this.#undecoded.clear();
      undecoded.forEach(({ topic, value }) => this.#handleRawData(topic, value));
    }
  }

  #serializeValue(value: unknown, type: string): unknown {
    if (basicTypes.includes(type)) {
      return value;
    } else if (type === 'json') {
      return JSON.stringify(value);
    } else if (type.startsWith(NT4Provider.STRUCT_PREFIX)) {
      let schemaType = type.split(NT4Provider.STRUCT_PREFIX)[1];
      const isArray = schemaType.endsWith('[]');
      if (isArray) {
        schemaType = schemaType.slice(0, -2);
      }
      if (!isArray && value instanceof Array) {
        return undefined;
      }
      return isArray
        ? this.#structDecoder.encodeArray(schemaType, value as any)
        : this.#structDecoder.encode(schemaType, value);
    }
  }

  componentUpdate(key: string, value: unknown, type: string) {
    if (type === 'structschema') {
      return;
    }
    const serializedValue = this.#serializeValue(value, type);
    const topic = this.#topics[key];
    if (topic) {
      this.#nt4.publishTopic(topic.name, topic.type);
      this.#nt4.addSample(topic.name, serializedValue);
      this.update(topic.name, value, type);
    } else if (type !== undefined) {
      this.#nt4.publishTopic(key, type);
      this.#nt4.addSample(key, serializedValue);
      this.#unannounced.set(key, value);
      this.update(key, value, type);
    }
  }

  setSubscriptions(subscriptions: Set<string>) {
    // subscriptions.
    const additions: string[] = [];
    const removals: string[] = [];
    subscriptions.forEach((subscription) => {
      if (!this.#subscriptions.has(subscription)) {
        additions.push(subscription);
      }
    });
    this.#subscriptions.forEach((_, subscription) => {
      if (!subscriptions.has(subscription)) {
        removals.push(subscription);
      }
    });
    removals.forEach((removal) => {
      this.#nt4.unsubscribe(this.#subscriptions.get(removal)!);
      this.#subscriptions.delete(removal);
    });
    additions.forEach((addition) => {
      const subscriptionId = this.#nt4.subscribe([addition], true, false, 0.02);
      this.#subscriptions.set(addition, subscriptionId);
    });
  }

  setEditing(isEditing: boolean) {
    if (typeof this.#subscribeAllId === 'number') {
      try {
        this.#nt4?.unsubscribe(this.#subscribeAllId);
      } catch {
        //
      }
      this.#subscribeAllId = undefined;
    }
    if (isEditing) {
      this.#subscribeAllId = this.#nt4.subscribe(['/'], true, false, 1 / 60);
    }
    this.#isConnected = isEditing;
  }
}
