import { useEffect, useRef, useState } from 'react';

export default function LiveTradingBackground({ image = '/images/blue-bull-bear.jpg' }) {
  const canvasRef = useRef(null);
  const [activeMode, setActiveMode] = useState('alive'); // 'alive' | 'minimal' | 'off'

  useEffect(() => {
    try {
      const saved = localStorage.getItem('fj_bg_mode');
      if (saved) setActiveMode(saved);
    } catch {}
  }, []);

  const toggleMode = () => {
    const next = activeMode === 'alive' ? 'minimal' : activeMode === 'minimal' ? 'off' : 'alive';
    setActiveMode(next);
    try {
      localStorage.setItem('fj_bg_mode', next);
    } catch {}
  };

  useEffect(() => {
    if (activeMode === 'off') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId = null;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    let isDark = document.documentElement.dataset.theme !== 'light';
    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.dataset.theme !== 'light';
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    // Mouse interactive trail
    const mouse = { x: -1000, y: -1000, radius: 120, radiusSq: 14400 };
    const handleMouseMove = (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    // Floating candlestick objects
    const candleCount = activeMode === 'alive' ? 28 : 12;
    const candles = Array.from({ length: candleCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      w: 8 + Math.random() * 9,
      bodyHeight: 16 + Math.random() * 34,
      wickTop: 7 + Math.random() * 15,
      wickBottom: 7 + Math.random() * 15,
      isBull: Math.random() > 0.48, // slightly more green
      speedY: 0.22 + Math.random() * 0.38,
      speedX: (Math.random() - 0.5) * 0.2,
      opacity: activeMode === 'alive' ? 0.2 + Math.random() * 0.22 : 0.14 + Math.random() * 0.14
    }));

    // Floating network nodes
    const nodeCount = activeMode === 'alive' ? 36 : 14;
    const nodes = Array.from({ length: nodeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      radius: 1.5 + Math.random() * 2,
      alpha: 0.15 + Math.random() * 0.25
    }));

    // Wave / market chart lines
    let waveOffset = 0;

    const render = () => {
      if (document.hidden) {
        animationId = null;
        return;
      }
      ctx.clearRect(0, 0, width, height);

      // 1. Draw subtle floating candlestick charts
      candles.forEach((c) => {
        c.y -= c.speedY;
        c.x += c.speedX;
        if (c.y < -60) {
          c.y = height + 40;
          c.x = Math.random() * width;
        }

        // Distance from mouse gives soft interactive glow
        const dx = mouse.x - c.x;
        const dy = mouse.y - c.y;
        const distSq = dx * dx + dy * dy;
        let boost = 1;
        if (distSq < mouse.radiusSq) {
          boost = 1 + (1 - Math.sqrt(distSq) / mouse.radius) * 1.5;
        }

        const color = c.isBull
          ? isDark ? `rgba(76, 195, 138, ${Math.min(0.85, c.opacity * boost)})` : `rgba(17, 115, 75, ${Math.min(0.75, c.opacity * 0.9 * boost)})`
          : isDark ? `rgba(255, 123, 114, ${Math.min(0.85, c.opacity * boost)})` : `rgba(179, 38, 30, ${Math.min(0.75, c.opacity * 0.9 * boost)})`;

        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1.75;

        // Draw upper & lower wicks
        ctx.beginPath();
        ctx.moveTo(c.x, c.y - c.wickTop);
        ctx.lineTo(c.x, c.y + c.bodyHeight + c.wickBottom);
        ctx.stroke();

        // Draw candle body
        ctx.fillRect(c.x - c.w / 2, c.y, c.w, c.bodyHeight);
      });

      // 2. Draw interactive node grid & connecting lines
      nodes.forEach((n) => {
        n.x += n.vx;
        n.y += n.vy;

        if (n.x < 0 || n.x > width) n.vx *= -1;
        if (n.y < 0 || n.y > height) n.vy *= -1;

        // Interaction with mouse
        const dx = mouse.x - n.x;
        const dy = mouse.y - n.y;
        const distSq = dx * dx + dy * dy;
        if (distSq > 0 && distSq < mouse.radiusSq) {
          const dist = Math.sqrt(distSq);
          n.x -= (dx / dist) * 1.2;
          n.y -= (dy / dist) * 1.2;
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fillStyle = isDark
          ? `rgba(109, 179, 224, ${n.alpha})`
          : `rgba(31, 95, 139, ${n.alpha * 0.6})`;
        ctx.fill();
      });

      // Connect nearby nodes (compare squared distance before Math.sqrt)
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[i].x - nodes[j].x;
          const dy = nodes[i].y - nodes[j].y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 12100) {
            const alpha = (1 - Math.sqrt(distSq) / 110) * 0.08;
            ctx.strokeStyle = isDark
              ? `rgba(109, 179, 224, ${alpha})`
              : `rgba(31, 95, 139, ${alpha * 0.5})`;
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.moveTo(nodes[i].x, nodes[i].y);
            ctx.lineTo(nodes[j].x, nodes[j].y);
            ctx.stroke();
          }
        }
      }

      // 3. Draw ambient market wave line in background
      if (activeMode === 'alive') {
        waveOffset += 0.008;
        ctx.beginPath();
        const baseH = height * 0.75;
        ctx.moveTo(0, baseH);
        for (let x = 0; x <= width; x += 30) {
          const y =
            baseH +
            Math.sin(x * 0.004 + waveOffset) * 40 +
            Math.cos(x * 0.008 - waveOffset * 0.7) * 25;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = isDark
          ? 'rgba(76, 195, 138, 0.04)'
          : 'rgba(17, 115, 75, 0.03)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      animationId = requestAnimationFrame(render);
    };

    const handleVisibility = () => {
      if (!document.hidden && animationId === null) {
        animationId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    render();

    return () => {
      if (animationId !== null) cancelAnimationFrame(animationId);
      themeObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [activeMode]);

  return (
    <>
      {activeMode !== 'off' && image && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <img
            src={image}
            alt=""
            decoding="async"
            fetchPriority="low"
            className={`h-full w-full object-cover object-center scale-105 transition-opacity duration-700 ${
              activeMode === 'alive' ? 'opacity-45' : 'opacity-25'
            }`}
          />
          {/* Theme-aware wash keeps the live candles and text sharp in both light and dark modes */}
          <div
            className={`absolute inset-0 transition-opacity duration-700 ${
              activeMode === 'alive' ? 'bg-paper/35' : 'bg-paper/60'
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-paper/45 via-transparent to-paper/75" />
        </div>
      )}
      {activeMode !== 'off' && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 opacity-100 transition-opacity duration-1000"
        />
      )}
      {/* Floating control widget to adjust background mood */}
      <button
        onClick={toggleMode}
        title={`Live background: ${activeMode}. Click to switch.`}
        className="fixed bottom-4 right-4 z-40 flex items-center gap-1.5 rounded-full border border-rule/70 bg-surface/80 px-2.5 py-1 text-xs text-ink/70 backdrop-blur-md transition-all hover:border-accent hover:text-ink shadow-sm"
      >
        <span
          className={`h-2 w-2 rounded-full ${
            activeMode === 'alive'
              ? 'animate-pulse bg-profit'
              : activeMode === 'minimal'
              ? 'bg-warn'
              : 'bg-rule'
          }`}
        />
        <span className="font-medium capitalize select-none">{activeMode} BG</span>
      </button>
    </>
  );
}
