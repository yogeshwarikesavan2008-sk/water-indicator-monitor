export type TankStatus = "LOW" | "MEDIUM" | "FULL";

/** At or below this percentage the tank counts as LOW. */
export const LOW_THRESHOLD = 25;
/** At or above this percentage the tank counts as FULL. */
export const FULL_THRESHOLD = 95;

export interface TankState {
  level: number;
  pumpOn: boolean;
}

export function clampLevel(level: number): number {
  return Math.min(100, Math.max(0, level));
}

export function getStatus(level: number): TankStatus {
  if (level <= LOW_THRESHOLD) return "LOW";
  if (level >= FULL_THRESHOLD) return "FULL";
  return "MEDIUM";
}

/** Pump turns ON when the water is LOW, OFF when the tank is FULL, and otherwise keeps its state. */
export function nextPumpState(level: number, pumpOn: boolean): boolean {
  const status = getStatus(level);
  if (status === "LOW") return true;
  if (status === "FULL") return false;
  return pumpOn;
}

/** The buzzer sounds when the tank becomes LOW or becomes FULL. */
export function shouldBuzz(previous: TankStatus, current: TankStatus): boolean {
  return previous !== current && current !== "MEDIUM";
}

/** One simulation step: water is used, the pump (if running) fills, then the pump rule is applied. */
export function stepTank(state: TankState, usage: number, fillRate: number): TankState {
  const level = clampLevel(state.level - usage + (state.pumpOn ? fillRate : 0));
  return { level, pumpOn: nextPumpState(level, state.pumpOn) };
}
