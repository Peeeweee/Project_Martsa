import React, { useRef, useState } from 'react';

interface TiltCard3DProps {
  children: React.ReactNode;
  className?: string;
  accentColor?: string;
  active?: boolean;
  onClick?: () => void;
}

/**
 * Tactile 3D-tilt editorial card that tracks pointer movement for smooth
 * perspective tilt, subtle glossy sheen, and hard-offset elevation on hover.
 */
export const TiltCard3D: React.FC<TiltCard3DProps> = ({
  children,
  className = '',
  accentColor,
  active = false,
  onClick,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const ry = (x - 0.5) * 14; // max +/- 7 deg
    const rx = (0.5 - y) * 12; // max +/- 6 deg
    setTilt({ rx, ry, gx: x * 100, gy: y * 100, hovered: true });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });
  };

  const shadowColor = active && accentColor ? accentColor : 'var(--border-strong)';

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      className={`group relative rounded-2xl border-2 transition-[box-shadow,border-color] duration-200 ${className}`}
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: active && accentColor ? accentColor : tilt.hovered ? 'var(--border-strong)' : 'var(--border-color)',
        transform: `perspective(850px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(${tilt.hovered ? -4 : 0}px)`,
        transition: tilt.hovered
          ? 'transform 90ms ease-out, box-shadow 180ms ease, border-color 180ms ease'
          : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 220ms ease, border-color 220ms ease',
        boxShadow: tilt.hovered
          ? `6px 8px 0px 0px ${shadowColor}`
          : active
            ? `3px 4px 0px 0px ${shadowColor}`
            : '0 1px 2px rgba(0,0,0,0.04)',
        transformStyle: 'preserve-3d',
      }}
    >
      {/* Subtle 3D glossy spotlight sheen */}
      <div
        className="pointer-events-none absolute inset-0 rounded-[14px] opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        style={{
          background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, ${accentColor ? accentColor + '22' : 'rgba(255,255,255,0.18)'}, transparent 65%)`,
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};
