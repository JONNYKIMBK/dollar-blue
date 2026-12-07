"use client";

import { memo, useId, useMemo } from "react";
import type { SparklinePoint } from "@/lib/currency";

interface SparklineProps {
  id: string;
  points: readonly SparklinePoint[];
  color: string;
  width?: number;
  height?: number;
}

const Sparkline = memo(function Sparkline({
  id,
  points,
  color,
  width = 76,
  height = 26,
}: SparklineProps) {
  const uniqueId = useId();
  const geometry = useMemo(() => {
    if (points.length < 2) {
      return null;
    }

    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const point of points) {
      if (point.value < min) {
        min = point.value;
      }
      if (point.value > max) {
        max = point.value;
      }
    }

    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return null;
    }

    const padX = 2.5;
    const padY = 3.5;
    const plotWidth = width - padX * 2;
    const plotHeight = height - padY * 2;
    const range = max - min;
    const stepX = plotWidth / (points.length - 1);

    const coords = points.map((point, index) => {
      const x = padX + index * stepX;
      const y =
        range === 0
          ? height / 2
          : padY + plotHeight - ((point.value - min) / range) * plotHeight;
      return {
        x: Number(x.toFixed(1)),
        y: Number(y.toFixed(1)),
      };
    });

    const first = coords[0];
    const last = coords[coords.length - 1];
    if (!first || !last) {
      return null;
    }

    const linePath = coords
      .map((coord, index) => `${index === 0 ? "M" : "L"}${coord.x},${coord.y}`)
      .join(" ");
    const baselineY = Number((height - padY).toFixed(1));
    const areaPath = `${linePath} L${last.x},${baselineY} L${first.x},${baselineY} Z`;

    return { linePath, areaPath, last };
  }, [height, points, width]);

  if (!geometry) {
    return null;
  }

  const gradientId = `sparkline-grad-${uniqueId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      focusable="false"
      data-testid={`sparkline-${id}`}
      style={{ display: "block", overflow: "visible" }}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.22} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={geometry.areaPath} fill={`url(#${gradientId})`} />
      <path
        d={geometry.linePath}
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={geometry.last.x} cy={geometry.last.y} r={2} fill={color} />
    </svg>
  );
});

export default Sparkline;
