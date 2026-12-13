"use client";

import { useEffect, useRef, useState } from "react";
import { CLAUDE_DOT, CODEX_DOT } from "@/app/claude-code-codex-token-usage/_components/page-styles";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import type { HeroSample } from "./hero-sample-data";
import { LineSegments } from "./line-segments";

const CYCLE_MS = 3200;

const FADE =
  "[grid-area:1/1] motion-safe:transition-[opacity,transform] motion-safe:duration-200 motion-safe:ease-out";

const agentName = (sample: HeroSample) => (sample.agent === "claude" ? "Claude Code" : "Codex");

export function HeroSampleLine({ samples }: { samples: HeroSample[] }) {
  const [active, setActive] = useState(0);
  const [previous, setPrevious] = useState<number | null>(null);
  const [autoplay, setAutoplay] = useState(true);
  const [held, setHeld] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    let intersecting = false;
    const update = () => setOnScreen(intersecting && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      intersecting = entry.isIntersecting;
      update();
    });
    observer.observe(node);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    if (!autoplay || held || !onScreen || reducedMotion || samples.length < 2) return;
    const timer = window.setTimeout(() => {
      setPrevious(active);
      setActive((active + 1) % samples.length);
    }, CYCLE_MS);
    return () => window.clearTimeout(timer);
  }, [active, autoplay, held, onScreen, reducedMotion, samples.length]);

  const show = (index: number) => {
    setAutoplay(false);
    if (index === active) return;
    setPrevious(active);
    setActive(index);
  };

  const fade = (index: number) => {
    if (index === active) return "opacity-100 motion-safe:delay-[120ms]";
    const away = index === previous ? "motion-safe:-translate-y-1.5" : "motion-safe:translate-y-1.5";
    return `pointer-events-none select-none opacity-0 ${away}`;
  };

  return (
    <div
      ref={rootRef}
      data-on-dark
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="mx-auto w-full max-w-xl overflow-hidden rounded-xl border border-white/10 bg-[#080808] text-left shadow-[0_22px_50px_-30px_rgba(217,119,87,0.6)]"
    >
      <div className="flex h-9 items-center gap-3 border-b border-white/[0.08] pr-1 pl-4">
        <div className="grid min-w-0 flex-1 overflow-hidden">
          {samples.map((sample, index) => (
            <span
              key={sample.id}
              aria-hidden={index !== active}
              className={`${FADE} ${fade(index)} flex items-center gap-2 whitespace-nowrap text-[11px] font-medium text-zinc-400`}
            >
              <span
                aria-hidden
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: sample.agent === "claude" ? CLAUDE_DOT : CODEX_DOT }}
              />
              {agentName(sample)}
              <span aria-hidden className="text-zinc-700">
                /
              </span>
              <span className="text-zinc-500">{sample.label}</span>
            </span>
          ))}
        </div>
        <div role="group" aria-label="Sample status lines" className="flex shrink-0">
          {samples.map((sample, index) => (
            <button
              key={sample.id}
              type="button"
              aria-label={`Show the ${agentName(sample)} ${sample.label} sample`}
              aria-pressed={index === active}
              onClick={() => show(index)}
              className="group grid h-9 w-9 place-items-center rounded-md"
            >
              <span
                aria-hidden
                className={`h-1 rounded-full motion-safe:transition-[width,background-color] motion-safe:duration-[250ms] ${
                  index === active
                    ? "w-4 bg-zinc-200"
                    : "w-1.5 bg-zinc-700 group-hover:bg-zinc-500"
                }`}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="grid px-4 py-3 font-mono text-[12px] leading-5 sm:text-[13px]">
        {samples.map((sample, index) => (
          <p key={sample.id} aria-hidden={index !== active} className={`${FADE} ${fade(index)} self-center`}>
            <LineSegments segments={sample.segments} separator={sample.separator} />
          </p>
        ))}
      </div>
    </div>
  );
}
