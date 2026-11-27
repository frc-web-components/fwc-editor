/**
 * Addresses a roboRIO may be reachable at, most likely first. Follows WPILib's
 * scheme: 10.TE.AM.2 where TE.AM is the team number split before its last two
 * digits (team 254 -> 10.2.54.2, team 10234 -> 10.102.34.2).
 */
export function getRobotAddressesFromTeamNumber(teamNumber: number) {
  const team = Math.max(0, Math.trunc(teamNumber));
  const te = Math.floor(team / 100);
  const am = team % 100;

  return [
    `10.${te}.${am}.2`,
    `172.22.11.2`,
    `roborio-${team}-FRC.local`,
    `roborio-${team}-FRC.lan`,
    `roborio-${team}-FRC.frc-field.local`,
  ];
}

export function getRobotAddresses(serverAddr: string) {
  const teamRegex = /^[0-9]+$/;
  const isTeamNumber =
    teamRegex.test(serverAddr) && !Number.isNaN(parseFloat(serverAddr));
  return isTeamNumber
    ? getRobotAddressesFromTeamNumber(parseFloat(serverAddr))
    : [serverAddr];
}

export function getRobotAddress(serverAddr: string) {
  return getRobotAddresses(serverAddr)[0];
}
