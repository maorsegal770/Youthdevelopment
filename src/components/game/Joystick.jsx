import React, { useEffect, useRef, useState } from 'react';

// On-screen joystick that writes into a game engine's `input.joyX/joyY`.
export default function Joystick({ gameRef }) {
  const baseRef = useRef(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pointer = useRef(null);

  // The joystick is hidden when the game leaves the playing state (a fact card, the end of a
  // chapter…). If a finger was still on it, pointerup never reaches us, so release it here —
  // otherwise the hero keeps running on its own when play resumes.
  useEffect(() => () => {
    const g = gameRef.current;
    if (g) { g.input.joyX = 0; g.input.joyY = 0; }
  }, [gameRef]);

  const update = (e) => {
    const rect = baseRef.current.getBoundingClientRect();
    const r = rect.width / 2;
    let x = (e.clientX - rect.left - r) / r;
    let y = (e.clientY - rect.top - r) / r;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    setKnob({ x, y });
    const g = gameRef.current;
    if (g) { g.input.joyX = x; g.input.joyY = -y; }
  };
  const end = () => {
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    const g = gameRef.current;
    if (g) { g.input.joyX = 0; g.input.joyY = 0; }
  };

  return (
    <div
      ref={baseRef}
      className="absolute bottom-6 left-6 w-32 h-32 rounded-full bg-white/15 border-2 border-white/40 backdrop-blur-sm touch-none select-none"
      onPointerDown={(e) => { pointer.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); update(e); }}
      onPointerMove={(e) => pointer.current === e.pointerId && update(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div
        className="absolute w-14 h-14 rounded-full bg-white/70 shadow-lg"
        style={{ left: `calc(50% - 28px + ${knob.x * 36}px)`, top: `calc(50% - 28px + ${knob.y * 36}px)` }}
      />
    </div>
  );
}
