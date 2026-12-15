import { useSubsystem } from '@frc-web-components/react';

/** The command a WPILib subsystem is running. */
export function SubsystemStatus({ topic }: { topic: string }) {
  const subsystem = useSubsystem(topic);

  if (!subsystem.exists) return <p>No subsystem at {topic}</p>;

  // While nothing else needs the subsystem, it runs its default command, if it has one.
  const isDefault = subsystem.hasDefault && subsystem.command === subsystem.default;

  return (
    <p>
      {subsystem.name} is running <b>{subsystem.command ?? 'nothing'}</b>
      {isDefault && ', its default command'}.
    </p>
  );
}
