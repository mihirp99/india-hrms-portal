"use client";

import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import { brand } from "@/brand";

/** Small dependency-free SVG charts for dashboards. */

export interface Segment {
  label: string;
  value: number;
  color: string;
}

export function DonutChart({ segments, centerLabel, centerValue, size = 168 }: { segments: Segment[]; centerLabel: string; centerValue: string; size?: number }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const total = segments.reduce((sum, s) => sum + s.value, 0) || 1;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const arcs = segments.map((s, i) => {
    const before = segments.slice(0, i).reduce((sum, p) => sum + p.value, 0);
    return { ...s, length: (s.value / total) * circumference, offset: (before / total) * circumference };
  });
  return (
    <Box
      component="svg"
      viewBox="0 0 140 140"
      role="img"
      aria-label={`${centerLabel}: ${segments.map((s) => `${s.label} ${s.value}`).join(", ")}`}
      sx={{ width: size, height: size, flexShrink: 0 }}
    >
      <circle cx="70" cy="70" r={radius} fill="none" stroke={isDark ? "rgba(255,255,255,0.1)" : "#f0ebe2"} strokeWidth="16" />
      {arcs.map((a) => (
        <circle
          key={a.label}
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          stroke={a.color}
          strokeWidth="16"
          strokeDasharray={`${Math.max(a.length - 2, 0)} ${circumference}`}
          strokeDashoffset={-a.offset}
          transform="rotate(-90 70 70)"
        />
      ))}
      <text x="70" y="68" textAnchor="middle" fontSize="24" fontWeight="700" fill={isDark ? "#f3efe8" : brand.black}>
        {centerValue}
      </text>
      <text x="70" y="86" textAnchor="middle" fontSize="9.5" fill={isDark ? "#b7b0a6" : "#554f4e"}>
        {centerLabel}
      </text>
    </Box>
  );
}

export function BarChart({ labels, values, highlightIndex, unit, height = 190 }: { labels: string[]; values: number[]; highlightIndex?: number; unit: string; height?: number }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const width = 520;
  const pad = { top: 14, right: 8, bottom: 26, left: 30 };
  const max = Math.max(...values, 1);
  const niceMax = Math.ceil(max / 2) * 2 || 2;
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const slot = innerW / values.length;
  const barW = Math.min(26, slot * 0.58);
  const ticks = [0, niceMax / 2, niceMax];
  const grid = isDark ? "rgba(255,255,255,0.1)" : "#eee7da";
  const mute = isDark ? "#b7b0a6" : "#7a7370";
  const ink = isDark ? "#f3efe8" : brand.black;
  return (
    <Box component="svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Bar chart, ${unit}`} sx={{ width: "100%", height: "auto", display: "block" }}>
      {ticks.map((t) => {
        const y = pad.top + innerH - (t / niceMax) * innerH;
        return (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke={grid} strokeDasharray={t === 0 ? undefined : "3 4"} />
            <text x={pad.left - 6} y={y + 3} textAnchor="end" fontSize="10" fill={mute}>
              {t}
            </text>
          </g>
        );
      })}
      {values.map((v, i) => {
        const h = (v / niceMax) * innerH;
        const x = pad.left + slot * i + (slot - barW) / 2;
        const y = pad.top + innerH - h;
        return (
          <g key={labels[i]}>
            <rect x={x} y={y} width={barW} height={Math.max(h, 0)} rx="5" fill={i === highlightIndex ? brand.red : isDark ? "rgba(211,26,34,0.35)" : "#e9cfd0"} />
            <text x={x + barW / 2} y={height - 8} textAnchor="middle" fontSize="10.5" fill={i === highlightIndex ? ink : mute} fontWeight={i === highlightIndex ? 700 : 400}>
              {labels[i]}
            </text>
          </g>
        );
      })}
    </Box>
  );
}

/** Smooth area/line chart with an optional horizontal target line (for example the 8 hour working day). */
export function AreaChart({ labels, values, target, targetLabel, unit, height = 220, yMax }: { labels: string[]; values: number[]; target?: number; targetLabel?: string; unit: string; height?: number; yMax: number }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const width = 620;
  const pad = { top: 16, right: 26, bottom: 28, left: 34 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (values.length === 1 ? innerW / 2 : (innerW / (values.length - 1)) * i);
  const y = (v: number) => pad.top + innerH - (v / yMax) * innerH;
  const grid = isDark ? "rgba(255,255,255,0.1)" : "#eee7da";
  const mute = isDark ? "#b7b0a6" : "#7a7370";
  const ink = isDark ? "#f3efe8" : brand.black;

  const points = values.map((v, i) => [x(i), y(v)] as const);
  let line = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    const [px, py] = points[i - 1];
    const [cx, cy] = points[i];
    const mid = (px + cx) / 2;
    line += ` C ${mid} ${py}, ${mid} ${cy}, ${cx} ${cy}`;
  }
  const area = `${line} L ${points[points.length - 1][0]} ${pad.top + innerH} L ${points[0][0]} ${pad.top + innerH} Z`;
  const ticks = [0, yMax / 2, yMax];

  return (
    <Box component="svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Area chart, ${unit}`} sx={{ width: "100%", height: "auto", display: "block" }}>
      <defs>
        <linearGradient id="dash-area" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={brand.red} stopOpacity="0.22" />
          <stop offset="100%" stopColor={brand.red} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke={grid} strokeDasharray={t === 0 ? undefined : "3 4"} />
          <text x={pad.left - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill={mute}>
            {t}
          </text>
        </g>
      ))}
      {target !== undefined && (
        <g>
          <line x1={pad.left} x2={width - pad.right} y1={y(target)} y2={y(target)} stroke={ink} strokeWidth="1" strokeDasharray="5 4" opacity="0.55" />
          <text x={pad.left + 4} y={y(target) - 5} textAnchor="start" fontSize="10" fill={ink} opacity="0.75">
            {targetLabel}
          </text>
        </g>
      )}
      <path d={area} fill="url(#dash-area)" />
      <path d={line} fill="none" stroke={brand.red} strokeWidth="2.5" strokeLinecap="round" />
      {points.map(([px, py], i) => (
        <circle key={labels[i]} cx={px} cy={py} r="3.5" fill={isDark ? theme.palette.background.paper : "#fff"} stroke={brand.red} strokeWidth="2" />
      ))}
      {labels.map((l, i) => (
        <text key={l} x={x(i)} y={height - 8} textAnchor="middle" fontSize="10.5" fill={mute}>
          {l}
        </text>
      ))}
    </Box>
  );
}
