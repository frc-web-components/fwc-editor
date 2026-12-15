import { useCameraStream } from '@frc-web-components/react';

/** A camera's live picture, by the name it has in CameraServer. */
export function CameraView({ name }: { name: string }) {
  // Tries each address the robot gives for the camera, and keeps trying until one works.
  const { containerRef, isConnected } = useCameraStream(name);

  return (
    <div style={{ position: 'relative', aspectRatio: '4 / 3', background: 'black', color: 'white' }}>
      {/* The picture goes in the element that has containerRef. Leave that element empty. */}
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />

      {/* Anything after it is drawn over the picture, such as a line to aim with. */}
      {isConnected ? (
        <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, background: 'lime' }} />
      ) : (
        <p style={{ position: 'absolute', margin: 8 }}>Waiting for the {name} camera...</p>
      )}
    </div>
  );
}
