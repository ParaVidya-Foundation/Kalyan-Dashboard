"use client";
import { cn } from "@/lib/utils";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createNoise3D } from "simplex-noise";

export const WavyBackground = ({
  children,
  className,
  containerClassName,
  colors,
  waveWidth,
  backgroundFill,
  blur = 10,
  speed = "fast",
  waveOpacity = 0.5,
  ...props
}: {
  children?: any;
  className?: string;
  containerClassName?: string;
  colors?: string[];
  waveWidth?: number;
  backgroundFill?: string;
  blur?: number;
  speed?: "slow" | "fast";
  waveOpacity?: number;
  [key: string]: any;
}) => {
  const noise = useMemo(() => createNoise3D(), []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationIdRef = useRef<number | null>(null);
  
  const speedIncrement = useMemo(() => {
    switch (speed) {
      case "fast":
        return 0.002;
      case "slow":
      default:
        return 0.001;
    }
  }, [speed]);

  const waveColors = useMemo(
    () =>
      colors ?? [
        "#38bdf8",
        "#818cf8",
        "#c084fc",
        "#e879f9",
        "#22d3ee",
      ],
    [colors],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    
    let prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const shouldReduceMotion = prefersReducedMotion.matches;

    // As large as the banner, not the window: the waves then stay whole in its lower third on every screen, below the text.
    const box = canvas.parentElement ?? canvas;
    let w = 0;
    let h = 0;
    let nt = 0;
    const measure = () => {
      w = ctx.canvas.width = Math.max(1, box.clientWidth);
      h = ctx.canvas.height = Math.max(1, box.clientHeight);
      ctx.filter = `blur(${blur}px)`;
    };
    measure();

    const drawWave = (n: number) => {
      nt += speedIncrement;
      for (let i = 0; i < n; i++) {
        ctx.beginPath();
        ctx.lineWidth = waveWidth || Math.min(50, h * 0.09);
        ctx.strokeStyle = waveColors[i % waveColors.length];
        for (let x = 0; x < w; x += 5) {
          const y = noise(x / 800, 0.3 * i, nt) * Math.min(100, h * 0.09);
          ctx.lineTo(x, y + h * 0.8);
        }
        ctx.stroke();
        ctx.closePath();
      }
    };

    let isMounted = true;
    let still = shouldReduceMotion;
    let inView = true;

    const paint = () => {
      ctx.fillStyle = backgroundFill || "white";
      ctx.globalAlpha = waveOpacity || 0.5;
      ctx.fillRect(0, 0, w, h);
      drawWave(5);
    };
    const render = () => {
      if (!isMounted) return;
      paint();
      animationIdRef.current = requestAnimationFrame(render);
    };

    const start = () => {
      if (animationIdRef.current !== null) {
        cancelAnimationFrame(animationIdRef.current);
      }
      render();
    };

    const stop = () => {
      if (animationIdRef.current !== null) {
        cancelAnimationFrame(animationIdRef.current);
        animationIdRef.current = null;
      }
    };
    /** Waves that don't move, for people who asked for less motion. Each layer is faint, so it takes several. */
    const picture = () => {
      for (let i = 0; i < 30; i++) paint();
    };
    const update = () => {
      if (still) {
        stop();
        picture();
      } else if (inView) start();
      else stop();
    };
    update();

    const resized = new ResizeObserver(() => {
      if (box.clientWidth === w && box.clientHeight === h) return;
      measure();
      if (still) picture();
    });
    resized.observe(box);
    // Nothing is drawn while the banner is out of sight.
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === inView) return;
      inView = entry.isIntersecting;
      if (!still) update();
    });
    seen.observe(box);

    const handlePrefChange = (event: MediaQueryListEvent) => {
      still = event.matches;
      update();
    };

    if (typeof prefersReducedMotion.addEventListener === "function") {
      prefersReducedMotion.addEventListener("change", handlePrefChange);
    } else if (typeof prefersReducedMotion.addListener === "function") {
      prefersReducedMotion.addListener(handlePrefChange);
    }

    return () => {
      isMounted = false;
      if (animationIdRef.current !== null) {
        cancelAnimationFrame(animationIdRef.current);
      }
      resized.disconnect();
      seen.disconnect();
      if (typeof prefersReducedMotion.removeEventListener === "function") {
        prefersReducedMotion.removeEventListener("change", handlePrefChange);
      } else if (typeof prefersReducedMotion.removeListener === "function") {
        prefersReducedMotion.removeListener(handlePrefChange);
      }
    };
  }, [backgroundFill, blur, noise, speedIncrement, waveColors, waveOpacity, waveWidth]);

  const [isSafari, setIsSafari] = useState(false);
  useEffect(() => {
    // I'm sorry but i have got to support it on safari.
    setIsSafari(
      typeof window !== "undefined" &&
        navigator.userAgent.includes("Safari") &&
        !navigator.userAgent.includes("Chrome")
    );
  }, []);

  return (
    <div
      className={cn(
        "h-screen flex flex-col items-center justify-center",
        containerClassName
      )}
    >
      <canvas
        aria-hidden
        className="absolute inset-0 z-0 h-full w-full"
        ref={canvasRef}
        style={{
          ...(isSafari ? { filter: `blur(${blur}px)` } : {}),
        }}
      ></canvas>
      <div className={cn("relative z-10", className)} {...props}>
        {children}
      </div>
    </div>
  );
};
