import { useCommand } from '@frc-web-components/react';

/** A button that runs a WPILib command, and cancels it while it's running. */
export function CommandButton({ topic }: { topic: string }) {
  const command = useCommand(topic);

  return (
    <button
      disabled={!command.exists}
      onClick={() => command.setRunning(!command.running)}
      style={{
        width: '100%',
        padding: 12,
        fontSize: 16,
        border: 'none',
        borderRadius: 6,
        color: 'white',
        background: !command.exists ? '#8a949e' : command.running ? '#c62828' : '#1565c0',
      }}
    >
      {command.running ? `Cancel ${command.name}` : command.name}
    </button>
  );
}
