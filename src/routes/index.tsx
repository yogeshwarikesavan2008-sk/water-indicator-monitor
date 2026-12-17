import { createFileRoute } from "@tanstack/react-router";
import { BellRing, Pause, Play, Power, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  FULL_THRESHOLD,
  LOW_THRESHOLD,
  getStatus,
  nextPumpState,
  shouldBuzz,
  stepTank,
  type TankState,
  type TankStatus,
} from "@/lib/tank";
import { cn } from "@/lib/utils";

const TITLE = "AquaLevel — Water Tank Monitor";
const DESCRIPTION =
  "See the water level in percent, LOW / MEDIUM / FULL status, automatic pump control and a buzzer alert.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const TICK_MS = 600;
const FILL_RATE = 4;

interface LogEntry {
  id: number;
  time: string;
  text: string;
}

const STATUS_STYLES: Record<TankStatus, { text: string; bg: string; note: string }> = {
  LOW: { text: "text-status-low", bg: "bg-status-low", note: "Water is low — pump is filling the tank." },
  MEDIUM: { text: "text-status-medium", bg: "bg-status-medium", note: "Water level is normal." },
  FULL: { text: "text-status-full", bg: "bg-status-full", note: "Tank is full — pump is stopped." },
};

const STATUSES: TankStatus[] = ["LOW", "MEDIUM", "FULL"];

function Index() {
  const [tank, setTank] = useState<TankState>({ level: 60, pumpOn: false });
  const [running, setRunning] = useState(true);
  const [usage, setUsage] = useState(2);
  const [soundOn, setSoundOn] = useState(true);
  const [buzzing, setBuzzing] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);

  const status = getStatus(tank.level);
  const percent = Math.round(tank.level);
  const style = STATUS_STYLES[status];

  const audioRef = useRef<AudioContext | null>(null);
  const logId = useRef(0);
  const prevStatus = useRef<TankStatus>(status);
  const prevPump = useRef(tank.pumpOn);
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;

  const unlockAudio = useCallback(() => {
    try {
      audioRef.current ??= new AudioContext();
      if (audioRef.current.state === "suspended") void audioRef.current.resume();
    } catch {
      // Sound is not available in this browser; the on-screen alert still shows.
    }
    return audioRef.current;
  }, []);

  // Browsers only allow sound after the first tap or click.
  useEffect(() => {
    document.addEventListener("pointerdown", unlockAudio, { once: true });
    return () => document.removeEventListener("pointerdown", unlockAudio);
  }, [unlockAudio]);

  const addLog = useCallback((text: string) => {
    logId.current += 1;
    const entry = { id: logId.current, time: new Date().toLocaleTimeString(), text };
    setLog((items) => [entry, ...items].slice(0, 8));
  }, []);

  const playBuzzer = useCallback(() => {
    const ctx = unlockAudio();
    if (!ctx || ctx.state !== "running") return;
    for (let i = 0; i < 3; i++) {
      const start = ctx.currentTime + i * 0.3;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = 2200;
      gain.gain.value = 0.06;
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.18);
    }
  }, [unlockAudio]);

  // Simulated tank: water is used all the time, the pump fills when it is ON.
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTank((t) => stepTank(t, usage, FILL_RATE)), TICK_MS);
    return () => clearInterval(timer);
  }, [running, usage]);

  // Pump and buzzer events.
  useEffect(() => {
    if (prevPump.current !== tank.pumpOn) {
      prevPump.current = tank.pumpOn;
      addLog(tank.pumpOn ? "Pump turned ON — water is low" : "Pump turned OFF — tank is full");
    }
    if (prevStatus.current !== status) {
      const buzz = shouldBuzz(prevStatus.current, status);
      prevStatus.current = status;
      if (buzz) {
        addLog(status === "LOW" ? "Buzzer alert — water level LOW" : "Buzzer alert — tank FULL");
        setBuzzing(true);
        if (soundRef.current) playBuzzer();
      }
    }
  }, [tank.pumpOn, status, addLog, playBuzzer]);

  useEffect(() => {
    if (!buzzing) return;
    const timer = setTimeout(() => setBuzzing(false), 1500);
    return () => clearTimeout(timer);
  }, [buzzing]);

  const setLevel = (level: number) =>
    setTank((t) => ({ level, pumpOn: nextPumpState(level, t.pumpOn) }));

  return (
    <main className="min-h-screen bg-background px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-xs tracking-[0.3em] text-primary uppercase">AquaLevel</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Water Tank Monitor</h1>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setRunning((r) => !r)}>
              {running ? <Pause /> : <Play />}
              {running ? "Pause simulation" : "Start simulation"}
            </Button>
            <Button
              variant="secondary"
              aria-pressed={soundOn}
              onClick={() => setSoundOn((s) => !s)}
            >
              {soundOn ? <Volume2 /> : <VolumeX />}
              {soundOn ? "Sound on" : "Sound off"}
            </Button>
          </div>
        </header>

        <div className="grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          {/* Tank */}
          <section className="rounded-2xl border bg-card p-6" aria-label="Water tank">
            <div className="flex items-stretch gap-4">
              <div
                className="relative h-96 flex-1 overflow-hidden rounded-b-3xl rounded-t-lg border-4 border-border bg-background"
                role="progressbar"
                aria-label="Water level"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <div
                  className="absolute inset-x-0 bottom-0 bg-linear-to-b from-water-top to-water-bottom transition-[height] duration-500 ease-linear"
                  style={{ height: `${tank.level}%` }}
                />
                <div
                  className="absolute inset-x-0 border-t border-dashed border-status-full/70"
                  style={{ bottom: `${FULL_THRESHOLD}%` }}
                />
                <div
                  className="absolute inset-x-0 border-t border-dashed border-status-low/70"
                  style={{ bottom: `${LOW_THRESHOLD}%` }}
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span
                    data-testid="level-percent"
                    className="font-mono text-6xl font-bold text-foreground drop-shadow-lg sm:text-7xl"
                  >
                    {percent}%
                  </span>
                  <span className="mt-1 text-sm font-medium text-foreground/80">Water level</span>
                </div>
              </div>
              <div className="relative w-10 font-mono text-xs text-muted-foreground">
                <span className="absolute left-0 -translate-y-1/2" style={{ top: `${100 - FULL_THRESHOLD}%` }}>
                  FULL
                </span>
                <span className="absolute left-0 -translate-y-1/2" style={{ top: `${100 - LOW_THRESHOLD}%` }}>
                  LOW
                </span>
              </div>
            </div>
          </section>

          <div className="grid gap-6">
            {/* Status */}
            <section className="rounded-2xl border bg-card p-6" aria-label="Status">
              <h2 className="text-sm font-medium text-muted-foreground">Status</h2>
              <p data-testid="status" className={cn("mt-1 font-mono text-5xl font-bold", style.text)}>
                {status}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">{style.note}</p>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {STATUSES.map((s) => (
                  <div
                    key={s}
                    className={cn(
                      "rounded-lg border py-2 text-center font-mono text-xs font-bold tracking-wider",
                      s === status
                        ? cn(STATUS_STYLES[s].bg, "border-transparent text-background")
                        : "text-muted-foreground",
                    )}
                  >
                    {s}
                  </div>
                ))}
              </div>
            </section>

            <div className="grid gap-6 sm:grid-cols-2">
              {/* Pump */}
              <section className="rounded-2xl border bg-card p-6" aria-label="Pump">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-medium text-muted-foreground">Pump (automatic)</h2>
                  <Power className={cn("size-5", tank.pumpOn ? "text-status-full" : "text-muted-foreground")} />
                </div>
                <p
                  data-testid="pump"
                  className={cn(
                    "mt-2 font-mono text-4xl font-bold",
                    tank.pumpOn ? "text-status-full" : "text-muted-foreground",
                  )}
                >
                  {tank.pumpOn ? "ON" : "OFF"}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Turns ON at {LOW_THRESHOLD}% or below, OFF at {FULL_THRESHOLD}% or above.
                </p>
              </section>

              {/* Buzzer */}
              <section className="rounded-2xl border bg-card p-6" aria-label="Buzzer">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-medium text-muted-foreground">Buzzer</h2>
                  <BellRing
                    className={cn("size-5", buzzing ? "animate-buzz text-status-low" : "text-muted-foreground")}
                  />
                </div>
                <p
                  data-testid="buzzer"
                  role="status"
                  className={cn(
                    "mt-2 font-mono text-4xl font-bold",
                    buzzing ? "text-status-low" : "text-muted-foreground",
                  )}
                >
                  {buzzing ? "ALERT" : "QUIET"}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Beeps when the tank becomes LOW or FULL.
                </p>
              </section>
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {/* Controls */}
          <section className="rounded-2xl border bg-card p-6" aria-label="Test controls">
            <h2 className="text-sm font-medium text-muted-foreground">Test controls</h2>
            <div className="mt-5">
              <div className="flex justify-between text-sm">
                <span id="level-label">Set water level</span>
                <span className="font-mono text-muted-foreground">{percent}%</span>
              </div>
              <Slider
                className="mt-3"
                aria-labelledby="level-label"
                min={0}
                max={100}
                step={1}
                value={[percent]}
                onValueChange={(v) => {
                  const next = v[0];
                  if (next !== undefined) setLevel(next);
                }}
              />
            </div>
            <div className="mt-6">
              <div className="flex justify-between text-sm">
                <span id="usage-label">Water usage speed</span>
                <span className="font-mono text-muted-foreground">{usage}</span>
              </div>
              <Slider
                className="mt-3"
                aria-labelledby="usage-label"
                min={0}
                max={3}
                step={1}
                value={[usage]}
                onValueChange={(v) => {
                  const next = v[0];
                  if (next !== undefined) setUsage(next);
                }}
              />
            </div>
          </section>

          {/* Log */}
          <section className="rounded-2xl border bg-card p-6" aria-label="Activity">
            <h2 className="text-sm font-medium text-muted-foreground">Activity</h2>
            {log.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                Pump and buzzer events will appear here.
              </p>
            ) : (
              <ul className="mt-4 space-y-2 text-sm">
                {log.map((entry) => (
                  <li key={entry.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                    <span className="font-mono text-xs leading-5 text-muted-foreground">{entry.time}</span>
                    <span>{entry.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
