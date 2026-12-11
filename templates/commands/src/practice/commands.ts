import { LOWEST_PRIORITY } from '@frc-web-components/react';
import type { PracticeCommand } from './PracticeScheduler';

// The practice robot's "robot code": its mechanisms and commands. Each command has the
// commands v3 Java it stands for above it. Try adding your own, then add a button for it
// in PracticeRobot.tsx.

/** The robot's mechanisms. In Java, each is a class that extends Mechanism. */
export const MECHANISMS = ['Drive', 'Intake', 'Shooter'];

/**
 * Each mechanism's default command, which runs whenever no other command is using it.
 * mechanism.idle() makes one named "<mechanism>[IDLE]" with the lowest priority, so any
 * command can take the mechanism from it.
 */
export const DEFAULT_COMMANDS: Record<string, PracticeCommand> = {
  // drive.setDefaultCommand(drive.run(co -> { while (true) { ...drive with the joysticks...; co.yield(); } }).named("Drive.TeleopDrive"));
  Drive: { name: 'Drive.TeleopDrive', requires: ['Drive'], seconds: Infinity },
  // intake.setDefaultCommand(intake.idle());
  Intake: { name: 'Intake[IDLE]', requires: ['Intake'], priority: LOWEST_PRIORITY, seconds: Infinity },
  // shooter.setDefaultCommand(shooter.idle());
  Shooter: { name: 'Shooter[IDLE]', requires: ['Shooter'], priority: LOWEST_PRIORITY, seconds: Infinity },
};

// intake.run(co -> { ...run the rollers until a ball is in... }).named("Intake.Intake")
export const intake: PracticeCommand = { name: 'Intake.Intake', requires: ['Intake'], seconds: 2 };

// intake.run(co -> { ...raise the intake... }).withPriority(10).named("Intake.Stow")
// Its priority of 10 means commands with the default priority of 0 can't interrupt it.
export const stow: PracticeCommand = { name: 'Intake.Stow', requires: ['Intake'], priority: 10, seconds: 1.5 };

// drive.run(co -> { ...follow the path... }).named("Drive.FollowPath[Hub]")
export const driveToHub: PracticeCommand = { name: 'Drive.FollowPath[Hub]', requires: ['Drive'], seconds: 3 };

// Command.sequence(
//     shooter.spinUp(),
//     Command.parallel(shooter.holdSpeed(), intake.feed()).named("Shoot.Feed"))
//   .named("Shoot")
// A group requires everything its commands do (Shooter and Intake), for as long as it runs.
export const shoot: PracticeCommand = {
  name: 'Shoot',
  sequence: [
    { name: 'Shooter.SpinUp', requires: ['Shooter'], seconds: 1 },
    {
      name: 'Shoot.Feed',
      parallel: [
        { name: 'Shooter.HoldSpeed', requires: ['Shooter'], seconds: 1.5 },
        { name: 'Intake.Feed', requires: ['Intake'], seconds: 1.5 },
      ],
    },
  ],
};

// Command.noRequirements(co -> {
//     co.await(drive.aimAtHub());
//     co.await(shoot());
//   }).named("Robot.AimAndShoot")
// It requires nothing itself: each command it awaits takes its mechanisms only while it
// runs, so while it aims, the shooter is still free for other commands.
export const aimAndShoot: PracticeCommand = {
  name: 'Robot.AimAndShoot',
  noRequirements: true,
  sequence: [{ name: 'Drive.AimAtHub', requires: ['Drive'], seconds: 1.2 }, shoot],
};
