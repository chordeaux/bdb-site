// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import Countdown, { splitRemaining } from "../Countdown";

describe("splitRemaining", () => {
  it("splits milliseconds into d/h/m/s", () => {
    const ms = ((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000 + 999;
    expect(splitRemaining(ms)).toEqual({ days: 2, hours: 3, minutes: 4, seconds: 5 });
  });

  it("clamps negatives to zero", () => {
    expect(splitRemaining(-5000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});

describe("<Countdown>", () => {
  const NOW = new Date("2026-12-01T08:00:00Z").getTime();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    refresh.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("renders the initial remaining time from the server-provided clock", () => {
    const target = new Date(NOW + (1 * 24 * 3600 + 2 * 3600 + 3 * 60 + 4) * 1000).toISOString();
    render(<Countdown target={target} initialNow={NOW} label="Voting opens in" />);
    expect(screen.getByText("Voting opens in")).toBeInTheDocument();
    expect(screen.getByTestId("countdown-days")).toHaveTextContent("01");
    expect(screen.getByTestId("countdown-hours")).toHaveTextContent("02");
    expect(screen.getByTestId("countdown-minutes")).toHaveTextContent("03");
    expect(screen.getByTestId("countdown-seconds")).toHaveTextContent("04");
  });

  it("ticks every second", () => {
    const target = new Date(NOW + 10_000).toISOString();
    render(<Countdown target={target} initialNow={NOW} label="x" />);
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getByTestId("countdown-seconds")).toHaveTextContent("07");
  });

  it("refreshes when it reaches zero, and keeps retrying until the server flips the page", () => {
    const target = new Date(NOW + 2000).toISOString();
    render(<Countdown target={target} initialNow={NOW} label="x" />);
    expect(refresh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(2000));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("countdown-seconds")).toHaveTextContent("00");
    // Server still says "closed" (e.g. clocks disagree) → try again shortly.
    act(() => vi.advanceTimersByTime(6000));
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it("follows the server clock even when the device clock is wrong", () => {
    vi.setSystemTime(NOW + 20_000); // phone is 20s fast
    const target = new Date(NOW + 10_000).toISOString();
    render(<Countdown target={target} initialNow={NOW} label="x" />);
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getByTestId("countdown-seconds")).toHaveTextContent("07");
    expect(refresh).not.toHaveBeenCalled();
  });
});
