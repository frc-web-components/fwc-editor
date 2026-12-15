import { useDriverStation, useNTValue } from '@frc-web-components/react';

const ALLIANCE_COLORS = { red: '#c62828', blue: '#1565c0' };

/** The match, the alliance, the robot's mode and the time left. */
export function MatchInfo({ matchTimeTopic }: { matchTimeTopic: string }) {
  // WPILib publishes everything here by itself, except the time left.
  const { alliance, station, matchType, matchNumber, enabled, mode, emergencyStopped } = useDriverStation();
  const [secondsLeft = -1] = useNTValue<number>(matchTimeTopic);

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = String(Math.floor(secondsLeft % 60)).padStart(2, '0');

  return (
    <div
      style={{
        padding: 12,
        borderRadius: 6,
        color: 'white',
        background: alliance ? ALLIANCE_COLORS[alliance] : '#607080',
      }}
    >
      <div style={{ textTransform: 'capitalize' }}>
        {matchType === 'none' ? 'No match' : `${matchType} ${matchNumber}`}
        {alliance && `, ${alliance} ${station}`}
      </div>
      <div style={{ fontSize: 44, fontWeight: 'bold', fontVariantNumeric: 'tabular-nums' }}>
        {secondsLeft < 0 ? '-:--' : `${minutes}:${seconds}`}
      </div>
      <div style={{ textTransform: 'capitalize' }}>{emergencyStopped ? 'Emergency stopped' : enabled ? mode : 'Disabled'}</div>
    </div>
  );
}
