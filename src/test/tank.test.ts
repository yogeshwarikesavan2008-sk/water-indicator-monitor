import { describe, expect, it } from "vitest";

import { getStatus, nextPumpState, shouldBuzz, stepTank } from "@/lib/tank";

describe("tank rules", () => {
  it("shows LOW, MEDIUM and FULL status from the level", () => {
    expect(getStatus(10)).toBe("LOW");
    expect(getStatus(50)).toBe("MEDIUM");
    expect(getStatus(100)).toBe("FULL");
  });

  it("turns the pump ON automatically when water is low", () => {
    expect(nextPumpState(10, false)).toBe(true);
  });

  it("turns the pump OFF when the tank is full", () => {
    expect(nextPumpState(100, true)).toBe(false);
  });

  it("keeps the pump as it was while the level is medium", () => {
    expect(nextPumpState(50, true)).toBe(true);
    expect(nextPumpState(50, false)).toBe(false);
  });

  it("buzzes when the tank becomes low or full, not when it returns to medium", () => {
    expect(shouldBuzz("MEDIUM", "LOW")).toBe(true);
    expect(shouldBuzz("MEDIUM", "FULL")).toBe(true);
    expect(shouldBuzz("LOW", "MEDIUM")).toBe(false);
    expect(shouldBuzz("LOW", "LOW")).toBe(false);
  });

  it("fills from low to full and then stops the pump", () => {
    let state = { level: 20, pumpOn: false };
    state = stepTank(state, 0, 0);
    expect(state.pumpOn).toBe(true);
    for (let i = 0; i < 40; i++) state = stepTank(state, 1, 4);
    expect(state.pumpOn).toBe(false);
    expect(state.level).toBeGreaterThanOrEqual(90);
  });
});
