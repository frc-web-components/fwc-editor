"""A practice robot for the docs' screenshots: publishes the NetworkTables topics the
FRC Dashboard template reads, with values that change, so the captures show a live
dashboard.

    python capture/practice_robot.py            # join a running robot simulator (localhost)
    python capture/practice_robot.py --server   # be the NetworkTables server yourself

It needs robotpy's ntcore (pip install pyntcore). Stop it with Ctrl+C.
"""

import math
import sys
import time

import ntcore

inst = ntcore.NetworkTableInstance.getDefault()
if "--server" in sys.argv:
    inst.startServer()
else:
    inst.startClient4("practice-robot")
    inst.setServer("localhost")

sd = inst.getTable("SmartDashboard")
fms = inst.getTable("FMSInfo")

# WPILib's DriverStation publishes these during a match.
fms.putString(".type", "FMSInfo")
fms.putString("EventName", "Week 0")
fms.putString("GameSpecificMessage", "")
fms.putNumber("MatchType", 2)  # qualification
fms.putNumber("MatchNumber", 42)
fms.putNumber("ReplayNumber", 0)
fms.putBoolean("IsRedAlliance", False)
fms.putNumber("StationNumber", 2)
# Enabled, teleoperated, FMS and driver station attached.
fms.putNumber("FMSControlData", 0x01 | 0x10 | 0x20)

# A SendableChooser, as SmartDashboard.putData("Auto Chooser", chooser) publishes it.
chooser = sd.getSubTable("Auto Chooser")
chooser.putString(".type", "String Chooser")
chooser.putStringArray("options", ["Do Nothing", "Leave Zone", "Two Piece Center", "Three Piece Amp Side"])
chooser.putString("default", "Leave Zone")
chooser.putString("active", "Two Piece Center")
chooser.putString("selected", "Two Piece Center")

# WPILib's Alert class.
alerts = sd.getSubTable("Alerts")
alerts.putString(".type", "Alerts")
alerts.putStringArray("errors", [])
alerts.putStringArray("warnings", ["Front left module encoder slow to respond"])
alerts.putStringArray("infos", ["Vision: AprilTag camera connected", "Auto: Two Piece Center loaded"])

# A Field2d, as SmartDashboard.putData("Field", field) publishes it.
field = sd.getSubTable("Field")
field.putString(".type", "Field2d")

# Topics for the docs' own examples.
sd.putNumber("Shooter/Speed", 0)
sd.putNumber("Shooter/Target Speed", 4200)
sd.putString("Intake/State", "Idle")

start = time.monotonic()
MATCH_LENGTH = 135.0

while True:
    t = time.monotonic() - start

    # The robot drives around a loop on the blue half of the field.
    x = 4.5 + 2.6 * math.cos(t * 0.35)
    y = 4.0 + 2.0 * math.sin(t * 0.7)
    heading = math.degrees(math.atan2(1.4 * math.cos(t * 0.7), -0.91 * math.sin(t * 0.35))) % 360
    field.putNumberArray("Robot", [x, y, heading])
    field.putNumberArray("Trajectory", [v for i in range(24) for v in (
        4.5 + 2.6 * math.cos(i / 24 * 2 * math.pi),
        4.0 + 2.0 * math.sin(i / 24 * 4 * math.pi),
        0.0,
    )])

    sd.putNumber("Heading", heading)
    sd.putNumber("Match Time", max(0.0, MATCH_LENGTH - (t % MATCH_LENGTH)))
    sd.putNumber("Battery Voltage", 12.3 + 0.35 * math.sin(t * 0.9) - 0.4 * max(0, math.sin(t * 2.1)))

    cycle = t % 12
    sd.putBoolean("Has Game Piece", 2 < cycle < 9)
    sd.putBoolean("Target Visible", 4 < cycle < 10)
    sd.putBoolean("Shooter Ready", 6 < cycle < 9)

    shooter_target = 4200 if cycle > 1.5 else 0
    sd.putNumber("Shooter/Target Speed", shooter_target)
    speed = sd.getNumber("Shooter/Speed", 0)
    sd.putNumber("Shooter/Speed", speed + (shooter_target - speed) * 0.08)
    sd.putString("Intake/State", "Intaking" if 1 < cycle < 2.5 else "Holding" if 2.5 <= cycle < 9 else "Idle")

    inst.flush()
    time.sleep(0.05)
