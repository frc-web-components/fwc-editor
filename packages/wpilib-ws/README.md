# @frc-web-components/wpilib-ws

A browser client for the WPILib WebSocket protocol (HALSim WS), in its WPILib 2027 (Systemcore) version. The robot simulator's `halsim_ws_server` extension serves this protocol, so a web page can read the simulated robot's outputs (PWMs, solenoids, LED strips, CAN motor controllers) and drive its inputs (the driver station, joysticks, encoders, DIOs set as inputs).

It started as a port of the client half of [node-wpilib-ws](https://github.com/bb-frc-workshops/node-wpilib-ws), which predates 2027. It uses the browser's `WebSocket`, so it has no dependencies. It keeps node-wpilib-ws's events and `*UpdateToWpilib` methods for the device types 2027 still has, and adds reconnecting, `stop()` and typed messages for every 2027 device type. There is no server.

The types follow WPILib's [hardware_ws_api.md](https://github.com/wpilibsuite/allwpilib/blob/main/simulation/halsim_ws_core/doc/hardware_ws_api.md) on allwpilib's main branch. The 2026 and earlier protocol differs: it has RoboRIO, Relay, dPWM, Accel and AO devices, and other PWM, Encoder, Joystick and DriverStation fields. Those messages still arrive, but untyped.

```sh
npm install @frc-web-components/wpilib-ws
```

For React, `@frc-web-components/react` wraps this client in a store and hooks: see its README.

## Usage

```ts
import { WPILibWSClient } from '@frc-web-components/wpilib-ws';

const client = new WPILibWSClient(); // ws://localhost:3300/wpilibws

client.on('dioEvent', (channel, payload) => {
  console.log(`DIO ${channel} is`, payload['<>value']);
});
client.on('openConnection', () => {
  // robotMode: 1 autonomous, 2 teleoperated, 3 utility (test)
  client.driverStationUpdateToWpilib({ '>robotMode': 2, '>enabled': true, '>new_data': true });
});

client.start();
```

The client keeps retrying until it connects, and reconnects whenever the connection drops, until you call `stop()`. Turn this off with `reconnect: false`.

The simulator's server talks to one client at a time. A second page, or a second client in the same page, is refused until the first disconnects.

## Messages

Every message is `{ type, device, data }`. `data` carries only the fields that changed. Each field's prefix gives its direction:

| Prefix | Direction |
| --- | --- |
| `<` | From the robot program (its outputs, such as a PWM's `'<raw'`) |
| `>` | To the robot program (its inputs, such as `'>enabled'`) |
| `<>` | Both (such as a DIO's `'<>value'`) |

`device` is a string. Depending on the type it is a port, module or device number (`"3"`), `""` for `DriverStation` and `Systemcore`, `"HAL"` for `HAL`, a Solenoid's module and port (`"0,1"`), or a name with an optional index, such as a Gyro's `"ADXRS450[0]"`, a DutyCycle's `"DutyCycleEncoder[1]"`, a CAN device's `"SparkMax[1]"` or a SimDevice's `"Name[1,2]"`. `namedDeviceId`, `simDeviceId`, `solenoidDeviceId`, `parseDeviceId` and `parseSolenoidDeviceId` build and split these.

| Device types | |
| --- | --- |
| Hardware | `AddressableLED`, `AI`, `CTREPCM`, `DIO`, `DriverStation`, `DutyCycle`, `Encoder`, `Gyro`, `HAL` (XRP only), `Joystick`, `PWM`, `Solenoid`, `Systemcore` |
| CAN | `CANMotor`, `CANEncoder`, `CANGyro`, `CANAccel`, `CANAIn`, `CANDIO`, `CANDutyCycle` |
| Other | `SimDevice`, whose fields are whatever the device defines |

A PWM device carries only the pulse width, `'<raw'`, in microseconds. A PWM motor controller reports its output, -1 to 1, as a SimDevice: type `SimDevice`, device `PWMMotorController[<channel>]`, field `'<Throttle'`. Other SimDevices named `Type:Name` (such as `Gyro:ADXRS450[1]` or `CANMotor:SparkMax[1]`) arrive as type `Type` and device `Name`, with whatever fields the device creates.

The driver station only reads new values when a message has `'>new_data'`. Joystick values are only seen with the next such message, too. Set the mode with `'>robotMode'`; WPILib still sends the legacy `'>autonomous'` and `'>test'` flags alongside it.

## API

| Member | What it does |
| --- | --- |
| `new WPILibWSClient(config?)` | `hostname` (`localhost`), `port` (3300), `uri` (`/wpilibws`) or a whole `url`; `reconnect` (true), `reconnectDelay` (1000 ms), `connectOnCreate`, `verbose`, and `WebSocket` for another implementation. |
| `start()`, `stop()` | Connect and keep reconnecting; close and stop. |
| `configure(config)` | Change the address. If the client is started, it reconnects to the new address. |
| `isReady()`, `isReadyP()`, `isStarted`, `url` | Connection state. |
| `update(type, device, payload)` | Send a payload for any device type. Returns false if not connected. |
| `sendMessage(msg)` | Send a whole message. |
| `analogInUpdateToWpilib`, `dioUpdateToWpilib`, `driverStationUpdateToWpilib`, `dutyCycleUpdateToWpilib`, `encoderUpdateToWpilib`, `gyroUpdateToWpilib`, `joystickUpdateToWpilib`, `pwmUpdateToWpilib`, `simDeviceUpdateToWpilib` | Typed senders, as in node-wpilib-ws. `dutyCycleUpdateToWpilib` takes a name and channel, since 2027 names DutyCycle devices. For the other types, use `update`. |
| `on(event, listener)`, `once`, `off` | `on` and `once` return a function that removes the listener. |

| Event | Arguments |
| --- | --- |
| `openConnection`, `ready` | none |
| `closeConnection` | `code`, `reason`. Only fires if the connection had opened. |
| `error` | The WebSocket's error `Event`. |
| `message` | Every valid message, including device types without their own event. |
| `sentMessage` | Every message this client sent. |
| `dutyCycleEvent`, `gyroEvent` | `deviceName`, `deviceChannel`, `payload` |
| `simDeviceEvent` | `deviceName`, `deviceIndex`, `deviceChannel`, `payload` |
| `analogInEvent`, `dioEvent`, `encoderEvent`, `joystickEvent`, `pwmEvent` | `channel`, `payload` |
| `driverStationEvent` | `payload` |

Other device types, such as Solenoid and the CAN devices, have no event of their own. Listen to `message` and narrow it with `isMessageOfType`:

```ts
import { isMessageOfType } from '@frc-web-components/wpilib-ws';

client.on('message', (msg) => {
  if (isMessageOfType(msg, 'Solenoid')) console.log(msg.device, msg.data['<output']);
});
```

The payload types (`PWMPayload`, `SolenoidPayload`, `CANMotorPayload`, ...) and `WPILibWSPayloads`, which maps each device type to its payload, are exported too. Device types this package doesn't describe, such as a vendor's, still arrive as `message` events, with `data` typed as a plain object.

## License

MIT. Parts are ported from node-wpilib-ws, under the ISC License: see [LICENSE](LICENSE).
