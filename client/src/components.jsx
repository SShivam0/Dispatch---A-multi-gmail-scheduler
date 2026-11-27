import React, { useEffect, useRef, useState } from 'react';

export function StatusBadge({ status }) {
  const prev = useRef(status);
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    if (prev.current === status) return undefined;
    prev.current = status;
    setChanged(true);
    const t = setTimeout(() => setChanged(false), 700);
    return () => clearTimeout(t);
  }, [status]);
  return <span className={`badge b-${status}${changed ? ' stamped' : ''}`}>{status}</span>;
}

export function Pipeline({ counts = {}, total }) {
  const order = ['sent', 'retrying', 'scheduled', 'failed', 'cancelled'];
  const sum = total || order.reduce((a, k) => a + (counts[k] || 0), 0) || 1;
  return (
    <div className="pipe" role="img" aria-label={order.map((k) => `${counts[k] || 0} ${k}`).join(', ')}>
      {order.map((k) =>
        counts[k] ? <span key={k} className={`seg s-${k}`} style={{ width: `${(counts[k] / sum) * 100}%` }} title={`${counts[k]} ${k}`} /> : null
      )}
    </div>
  );
}

export function fmt(date) {
  return date ? new Date(date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '–';
}

export function Skeleton({ h = 18, w = '100%', style }) {
  return <div className="skel" style={{ height: h, width: w, ...style }} aria-hidden="true" />;
}

export function useCountUp(target, ms = 900) {
  const [value, setValue] = useState(0);
  const shown = useRef(0);
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      shown.current = target;
      setValue(target);
      return undefined;
    }
    const from = shown.current;
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      shown.current = Math.round(from + (target - from) * eased);
      setValue(shown.current);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

export function AirmailEnvelope({ className = '' }) {
  return (
    <svg className={`airmail-env ${className}`} viewBox="0 0 360 240" role="img" aria-label="An airmail envelope">
      <defs>
        <pattern id="air-stripes" width="48" height="48" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect width="12" height="48" fill="#d5362b" />
          <rect x="12" width="12" height="48" fill="#fbfcfe" />
          <rect x="24" width="12" height="48" fill="#2757a8" />
          <rect x="36" width="12" height="48" fill="#fbfcfe" />
        </pattern>
      </defs>
      <rect width="360" height="240" rx="6" fill="url(#air-stripes)" />
      <rect x="14" y="14" width="332" height="212" rx="3" fill="#fbfcfe" />
      <path d="M14 14 L180 132 L346 14" fill="none" stroke="#c3d0e2" strokeWidth="2" />
      <rect x="36" y="34" width="86" height="6" rx="2" fill="#c3d0e2" />
      <rect x="36" y="48" width="64" height="6" rx="2" fill="#c3d0e2" />
      <rect x="120" y="150" width="190" height="9" rx="2" fill="#8ea3c2" />
      <rect x="120" y="170" width="150" height="9" rx="2" fill="#c3d0e2" />
      <rect x="120" y="190" width="110" height="9" rx="2" fill="#c3d0e2" />
      <g transform="translate(278 28)">
        <rect width="58" height="70" fill="#fbfcfe" stroke="#d5362b" strokeWidth="3" strokeDasharray="4 3" />
        <rect x="8" y="8" width="42" height="54" fill="#d5362b" />
        <path d="M15 24 h28 v18 h-28 z M15 24 l14 11 l14 -11" fill="none" stroke="#fbfcfe" strokeWidth="2.5" strokeLinejoin="round" />
      </g>
      <g className="env-postmark" fill="none" stroke="#14274a" strokeWidth="2.5">
        <circle cx="262" cy="84" r="30" />
        <path d="M150 72 q8 -7 16 0 t16 0 t16 0 t16 0 t16 0 M150 84 q8 -7 16 0 t16 0 t16 0 t16 0 t16 0 M150 96 q8 -7 16 0 t16 0 t16 0 t16 0 t16 0" />
      </g>
    </svg>
  );
}
