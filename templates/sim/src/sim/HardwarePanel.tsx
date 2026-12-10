import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Slider from '@mui/material/Slider';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import {
  NumberBar,
  useWpilibWsDevices,
  useWpilibWsStore,
  type AnyWPILibWSDeviceType,
} from '@frc-web-components/react';
import { DeviceFields } from './DeviceFields';
import { LedStrip } from './LedStrip';
import { Panel } from './Panel';

// The robot program's hardware, as the simulator reports it. Each device shows up
// once the robot program creates it. Inputs (digital inputs, analog voltages, and
// the input fields of other devices) can be changed here; outputs are shown.

/** Device types with a section of their own, and types that aren't hardware. */
const OWN_SECTION = new Set(['DIO', 'AI', 'Encoder', 'PWM', 'CTREPCM', 'Solenoid', 'AddressableLED', 'CANMotor']);
const NOT_HARDWARE = new Set(['DriverStation', 'Joystick', 'HAL']);

/** A PWM motor controller reports its output as this SimDevice: PWMMotorController[<channel>]. */
const isPwmMotor = (device: string) => device.startsWith('PWMMotorController[');

/** Device names in order, with numbers in numeric order: 2 before 10. */
const sorted = (ids: string[]) => [...ids].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

/** Devices of a type that the robot program has created, by name, in order. */
function useInitialized<T extends AnyWPILibWSDeviceType>(type: T) {
  const devices = useWpilibWsDevices(type);
  return sorted(Object.keys(devices))
    .filter((id) => (devices[id] as Record<string, unknown>)['<init'] === true)
    .map((id) => [id, devices[id]] as const);
}

export function HardwarePanel() {
  // Solenoids don't count: the simulator sends every port, used or not.
  const hasHardware = useWpilibWsStore((s) =>
    Object.keys(s.devices).some((type) => !NOT_HARDWARE.has(type) && type !== 'Solenoid'),
  );
  const isConnected = useWpilibWsStore((s) => s.isConnected);

  return (
    <Panel title="Hardware">
      {!hasHardware ? (
        <Typography color="textSecondary">
          {isConnected
            ? 'Devices appear here as your robot program creates them.'
            : 'Start your robot program in simulation to see its devices.'}
        </Typography>
      ) : (
        <Stack spacing={3}>
          <Motors />
          <DigitalIO />
          <AnalogInputs />
          <Encoders />
          <Pneumatics />
          <Leds />
          <PwmOutputs />
          <OtherDevices />
        </Stack>
      )}
    </Panel>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box>
      <Typography variant="subtitle2" color="primary" sx={{ mb: 1 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

/** A name next to what it shows. */
function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center', minHeight: 36 }}>
      <Typography variant="body2" sx={{ width: 150, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis' }} title={name}>
        {name}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
    </Stack>
  );
}

/** PWM motor controllers and CAN motor controllers: their output, -1 to 1. */
function Motors() {
  const simDevices = useWpilibWsDevices('SimDevice');
  const canMotors = useWpilibWsDevices('CANMotor');
  const pwm = sorted(Object.keys(simDevices).filter(isPwmMotor));
  const can = sorted(Object.keys(canMotors));
  if (pwm.length + can.length === 0) return null;
  return (
    <Section title="Motors">
      {pwm.map((id) => (
        <Row key={id} name={`PWM ${id.slice('PWMMotorController['.length, -1)}`}>
          <NumberBar value={Number(simDevices[id]['<Throttle'] ?? 0)} numTickMarks={0} style={{ width: '100%' }} />
        </Row>
      ))}
      {can.map((id) => (
        <Row key={id} name={`CAN ${id}`}>
          <NumberBar value={canMotors[id]['<percentOutput'] ?? 0} numTickMarks={0} style={{ width: '100%' }} />
        </Row>
      ))}
    </Section>
  );
}

/** Digital inputs you can switch, and digital outputs the robot program sets. */
function DigitalIO() {
  const dios = useInitialized('DIO');
  const update = useWpilibWsStore((s) => s.update);
  if (dios.length === 0) return null;
  return (
    <Section title="Digital I/O">
      <Grid container spacing={1}>
        {dios.map(([id, dio]) => (
          <Grid key={id} size={{ xs: 6, sm: 4, md: 3 }}>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
              {dio['<input'] === false ? (
                <Box
                  sx={{
                    width: 18,
                    height: 18,
                    m: '10px',
                    borderRadius: '50%',
                    bgcolor: dio['<>value'] ? 'warning.main' : 'action.disabled',
                  }}
                />
              ) : (
                <Switch checked={dio['<>value'] === true} onChange={(e) => update('DIO', id, { '<>value': e.target.checked })} />
              )}
              <Typography variant="body2">
                DIO {id} {dio['<input'] === false ? 'out' : 'in'}
              </Typography>
            </Stack>
          </Grid>
        ))}
      </Grid>
    </Section>
  );
}

/** Analog inputs: drag to set the voltage the robot program reads. */
function AnalogInputs() {
  const inputs = useInitialized('AI');
  const update = useWpilibWsStore((s) => s.update);
  if (inputs.length === 0) return null;
  return (
    <Section title="Analog inputs">
      {inputs.map(([id, ai]) => {
        const volts = ai['>voltage'] ?? 0;
        return (
          <Row key={id} name={`AI ${id}: ${volts.toFixed(2)} V`}>
            <Slider
              size="small"
              min={0}
              max={5}
              step={0.01}
              value={volts}
              onChange={(_, v) => update('AI', id, { '>voltage': v as number })}
              aria-label={`Analog input ${id} voltage`}
            />
          </Row>
        );
      })}
    </Section>
  );
}

/** Encoders: the count and rate. Your robot's simulation code usually sets these. */
function Encoders() {
  const encoders = useInitialized('Encoder');
  if (encoders.length === 0) return null;
  return (
    <Section title="Encoders">
      {encoders.map(([id, e]) => (
        <Row key={id} name={`Encoder ${id} (DIO ${e['<channel_a'] ?? '?'}, ${e['<channel_b'] ?? '?'})`}>
          <Typography variant="body2">
            Count {e['>count'] ?? 0} · Rate {(e['>rate'] ?? 0).toFixed(2)}/s
            {e['<reverse_direction'] ? ' · reversed' : ''}
          </Typography>
        </Row>
      ))}
    </Section>
  );
}

/** Pneumatics modules: the compressor, and each solenoid's state. */
function Pneumatics() {
  const modules = useInitialized('CTREPCM');
  const solenoids = useWpilibWsDevices('Solenoid');
  if (modules.length === 0) return null;
  return (
    <Section title="Pneumatics">
      {modules.map(([module, pcm]) => {
        // The simulator sends every port of every module. Show this module's.
        const ports = sorted(Object.keys(solenoids).filter((id) => id.startsWith(`${module},`)));
        return (
          <Row key={module} name={`Module ${module}`}>
            <Stack spacing={1}>
              <Typography variant="body2">
                Compressor {pcm['>on'] ? 'on' : 'off'} · {(pcm['>current'] ?? 0).toFixed(1)} A · pressure switch{' '}
                {pcm['>pressure_switch'] ? 'full' : 'not full'}
                {pcm['<closed_loop'] ? ' · closed loop' : ''}
              </Typography>
              <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                {ports.map((id) => (
                  <Box
                    key={id}
                    sx={{
                      px: 1,
                      borderRadius: 1,
                      fontSize: 13,
                      bgcolor: solenoids[id]['<output'] ? 'success.main' : 'action.selected',
                    }}
                  >
                    {id.split(',')[1]}
                  </Box>
                ))}
              </Stack>
            </Stack>
          </Row>
        );
      })}
    </Section>
  );
}

function Leds() {
  const strips = useInitialized('AddressableLED');
  if (strips.length === 0) return null;
  return (
    <Section title="LED strips">
      {strips.map(([id, strip]) => (
        <Row key={id} name={`LEDs ${id} (${strip['<length'] ?? 0})`}>
          <LedStrip strip={strip} />
        </Row>
      ))}
    </Section>
  );
}

/** PWM outputs: the pulse width the robot program sends, such as to a servo. */
function PwmOutputs() {
  const pwms = useInitialized('PWM');
  if (pwms.length === 0) return null;
  return (
    <Section title="PWM outputs">
      <Grid container spacing={1}>
        {pwms.map(([id, pwm]) => (
          <Grid key={id} size={{ xs: 6, sm: 4, md: 3 }}>
            <Typography variant="body2">
              PWM {id}: {pwm['<raw'] ? `${pwm['<raw']} µs` : 'off'}
            </Typography>
          </Grid>
        ))}
      </Grid>
    </Section>
  );
}

/**
 * Everything else: gyros, duty cycle encoders, CAN devices, Systemcore and
 * SimDevices from vendor libraries. Their fields depend on the device.
 */
function OtherDevices() {
  const devices = useWpilibWsStore((s) => s.devices);
  const update = useWpilibWsStore((s) => s.update);
  const others = Object.keys(devices)
    .filter((type) => !OWN_SECTION.has(type) && !NOT_HARDWARE.has(type))
    .sort()
    .flatMap((type) =>
      sorted(Object.keys(devices[type]))
        .filter((id) => !(type === 'SimDevice' && isPwmMotor(id)))
        .map((id) => ({ type, id, fields: devices[type][id] })),
    );
  if (others.length === 0) return null;
  return (
    <Section title="Other devices">
      <Grid container spacing={2}>
        {others.map(({ type, id, fields }) => (
          <Grid key={`${type}/${id}`} size={{ xs: 12, sm: 6 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {type === 'SimDevice' ? id : `${type} ${id}`.trim()}
            </Typography>
            <DeviceFields fields={fields} onChange={(field, value) => update(type, id, { [field]: value })} />
          </Grid>
        ))}
      </Grid>
    </Section>
  );
}
