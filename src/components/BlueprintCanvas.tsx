import { useEffect, useRef } from "react";

interface BlueprintCanvasProps {
  className?: string;
}

/**
 * Lightweight 60fps interactive architectural grid canvas.
 * Gently draws subtle vector connections near the pointer with zero DOM clutter.
 * Respects prefers-reduced-motion automatically.
 */
export function BlueprintCanvas({ className = "" }: BlueprintCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let animId = 0;
    let width = 0;
    let height = 0;
    const pointer = { x: -9999, y: -9999, active: false };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);

    const rootStyles = getComputedStyle(document.documentElement);
    const hexToRgb = (hex: string, fallback: [number, number, number]): [number, number, number] => {
      const clean = hex.trim().replace("#", "");
      if (clean.length !== 6) return fallback;
      const num = parseInt(clean, 16);
      if (Number.isNaN(num)) return fallback;
      return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    };
    const [pr, pg, pb] = hexToRgb(rootStyles.getPropertyValue("--primary"), [31, 95, 91]);
    const [ir, ig, ib] = hexToRgb(rootStyles.getPropertyValue("--ink"), [20, 38, 31]);

    const spacing = 42;

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      const t = time * 0.001;

      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const baseX = c * spacing;
          const baseY = r * spacing;

          let drawX = baseX;
          let drawY = baseY;
          let distFactor = 0;

          if (pointer.active && !reducedMotion) {
            const dx = pointer.x - baseX;
            const dy = pointer.y - baseY;
            const dist = Math.hypot(dx, dy);
            const maxRadius = 170;
            if (dist < maxRadius) {
              distFactor = 1 - dist / maxRadius;
              drawX += (dx / (dist || 1)) * distFactor * -6;
              drawY += (dy / (dist || 1)) * distFactor * -6;
            }
          }

          const wave = reducedMotion ? 0 : Math.sin(t + c * 0.4 + r * 0.35) * 0.12;
          const alpha = 0.11 + distFactor * 0.45 + Math.max(0, wave);

          ctx.fillStyle =
            distFactor > 0.15
              ? `rgba(${pr}, ${pg}, ${pb}, ${Math.min(0.85, alpha)})`
              : `rgba(${ir}, ${ig}, ${ib}, ${Math.min(0.28, alpha)})`;

          const radius = 1.1 + distFactor * 1.6;
          ctx.beginPath();
          ctx.arc(drawX, drawY, radius, 0, Math.PI * 2);
          ctx.fill();

          if (distFactor > 0.35) {
            ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, ${distFactor * 0.24})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(drawX, drawY);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }
      }

      if (!reducedMotion) {
        animId = window.requestAnimationFrame(draw);
      }
    };

    if (reducedMotion) {
      draw(0);
    } else {
      animId = window.requestAnimationFrame(draw);
    }

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
