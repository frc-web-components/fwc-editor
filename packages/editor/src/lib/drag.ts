/** The drag data type of a topic from the topics tree. Its text/plain is the topic's name too. */
export const TOPIC_MIME = 'application/x-fwc-topic';

/**
 * The drag data type of a simulated device's field from the topics tree: JSON of its
 * device type, device and field. Its text/plain is a useWpilibWsValue call that reads it.
 */
export const SIM_MIME = 'application/x-fwc-sim';

const quote = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** The arguments of useWpilibWsValue for a device's field: "'PWM', 0, '<speed'". Channels are numbers. */
export const simHookArgs = (type: string, device: string, field: string) =>
  `${quote(type)}, ${/^(0|[1-9]\d*)$/.test(device) ? device : quote(device)}, ${quote(field)}`;

/** A useWpilibWsValue call that reads a device's field. */
export const simHookCall = (type: string, device: string, field: string) => `useWpilibWsValue(${simHookArgs(type, device, field)})`;
