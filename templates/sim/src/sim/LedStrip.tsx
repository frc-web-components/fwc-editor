import Box from '@mui/material/Box';
import type { AddressableLEDPayload } from '@frc-web-components/react';

/** An addressable LED strip, one square per LED, in the colors the robot program set. */
export function LedStrip({ strip }: { strip: AddressableLEDPayload }) {
  const leds = strip['<data'] ?? [];
  const length = strip['<length'] ?? leds.length;
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '2px' }}>
      {Array.from({ length }, (_, i) => {
        const led = leds[i];
        return (
          <Box
            key={i}
            title={`LED ${i}`}
            sx={{
              width: 10,
              height: 10,
              borderRadius: '2px',
              bgcolor: led ? `rgb(${led.r}, ${led.g}, ${led.b})` : 'black',
              boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.15)',
            }}
          />
        );
      })}
    </Box>
  );
}
