# @frc-web-components/robot-react

A NetworkTables 4 client and React hooks for building FRC robot dashboards. The FWC editor's starter template is built with it.

```sh
npm install @frc-web-components/robot-react
```

It needs React 18 or later.

## Connecting

One NetworkTables connection is shared by the whole app. `useConnectionSettings` remembers whether to connect to a simulator or to a robot by team number, in `localStorage`. `addressFor` turns those settings into the address to connect to:

```tsx
import { useEffect } from 'react';
import { addressFor, useConnectionSettings, useNt4Store } from '@frc-web-components/robot-react';

export function useRobotConnection() {
  const address = useConnectionSettings((s) => addressFor(s.mode, s.teamNumber));
  const connect = useNt4Store((s) => s.connect);
  useEffect(() => connect(address), [address, connect]);
}
```

`connect` takes `localhost`, a team number (connects to `10.TE.AM.2`) or any host name.

## Reading and writing topics

```tsx
import { useNTConnection, useNTValue } from '@frc-web-components/robot-react';

export function Speed() {
  const { isConnected } = useNTConnection();
  const [speed = 0] = useNTValue<number>('/SmartDashboard/Speed');
  return <p>{isConnected ? speed.toFixed(1) : 'Not connected'}</p>;
}
```

`useNTValue` returns the topic's value and a function that publishes a new one.

| Export | What it does |
| --- | --- |
| `useNTValue(key, default?)` | A topic's value and a setter. |
| `useNTConnection()` | `isConnected`, `address`, `connect` and `disconnect`. |
| `useNTKeys()` | The names of every topic seen so far. |
| `useNTKeyExists(key)` | Whether a topic has been seen. |
| `useNt4Store` | The zustand store underneath: `topics` (value, type and timestamp by name), `isConnected`, `address`, `connect`, `disconnect` and `updateTopic`. Select from it for anything the hooks don't cover. |
| `useConnectionSettings`, `addressFor`, `parseTeamNumber` | Simulation or robot, and the team number, remembered between visits. |
| `NT4Provider`, `NT4_Client`, `StructDecoder`, `getRobotAddress` | The client the store is built on. |

`ProtoDecoder` decodes protobuf-encoded topics. It's in `@frc-web-components/robot-react/proto`, so apps that don't import it don't load protobufjs.
