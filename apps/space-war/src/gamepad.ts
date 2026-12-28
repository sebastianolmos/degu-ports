import type { VirtualGamepadConfig, VirtualGamepadState } from "@degu-gfx/core";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "./config.ts";

export const NEUTRAL_GAMEPAD_STATE: VirtualGamepadState = {
  direction: [0, 0],
  buttonDown: false,
};

/**
 * Logical 600x900 top-left virtual gamepad layout (DEGU 025, DEV-9).
 * Bottom-left HUD hearts sit at y = 855 (x = 30, 75, 120); placing the
 * joystick at (110, 740) with radius 72 keeps its bottom edge at y = 812,
 * leaving 43 logical px vertical clearance above the heart row.
 */
export const SPACE_WAR_GAMEPAD_CONFIG: VirtualGamepadConfig = {
  boardSize: [LOGICAL_WIDTH, LOGICAL_HEIGHT],
  joystickCenter: [110, 740],
  joystickRadius: 72,
  knobRadius: 30,
  deadZone: 10,
  buttonCenter: [490, 740],
  buttonRadius: 64,
  palette: {
    base: [0.14, 0.2, 0.3, 0.34],
    knob: [0.75, 0.84, 0.96, 0.56],
    knobActive: [0.25, 0.78, 1.0, 0.82],
    button: [0.2, 0.55, 0.85, 0.42],
    buttonActive: [1.0, 0.58, 0.16, 0.82],
  },
};

export interface TouchDetectionWindow {
  readonly matchMedia?: (query: string) => { readonly matches: boolean };
}

export interface TouchDetectionNavigator {
  readonly maxTouchPoints?: number;
}

export function detectDefaultTouchControls(
  win: TouchDetectionWindow | undefined =
    typeof window !== "undefined" ? window : undefined,
  nav: TouchDetectionNavigator | undefined =
    typeof navigator !== "undefined" ? navigator : undefined,
): boolean {
  const coarsePointer =
    typeof win?.matchMedia === "function" &&
    win.matchMedia("(pointer: coarse)").matches;
  const hasTouchPoints = (nav?.maxTouchPoints ?? 0) > 0;
  return Boolean(coarsePointer || hasTouchPoints);
}
