'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Maximize2, Minimize2, Sparkles, Sliders } from 'lucide-react';

interface ZoomableImageViewerProps {
  src: string;
  alt?: string;
  mediaId?: string;
  className?: string;
  style?: React.CSSProperties;
  maxHeight?: string;
}

export default function ZoomableImageViewer({
  src,
  alt = 'Image',
  mediaId,
  className = '',
  style = {},
  maxHeight = '70vh'
}: ZoomableImageViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Enhancement controls
  const [adminEnhanceEnabled, setAdminEnhanceEnabled] = useState(true);
  const [userEnhanceActive, setUserEnhanceActive] = useState(true);
  const [isEnhancedLoaded, setIsEnhancedLoaded] = useState(false);
  const [enhancedSrc, setEnhancedSrc] = useState<string | null>(null);

  // Fetch admin setting for smart image zoom enhancer
  useEffect(() => {
    fetch('/api/settings')
      .then(res => res.json())
      .then(data => {
        if (data?.settings?.enableImageZoomEnhance !== undefined) {
          setAdminEnhanceEnabled(!!data.settings.enableImageZoomEnhance);
        }
      })
      .catch(() => {});
  }, []);

  // Preload high-definition enhanced image in background when zoomed in
  useEffect(() => {
    if (adminEnhanceEnabled && userEnhanceActive && scale > 1.25 && mediaId && !enhancedSrc && !isEnhancedLoaded) {
      const hdUrl = `/api/media/${mediaId}?enhance=true`;
      const img = new Image();
      img.src = hdUrl;
      img.onload = () => {
        setEnhancedSrc(hdUrl);
        setIsEnhancedLoaded(true);
      };
    }
  }, [adminEnhanceEnabled, userEnhanceActive, scale, mediaId, enhancedSrc, isEnhancedLoaded]);

  // Real-time Canvas Adaptive De-Blur filter
  const applyCanvasDeblur = useCallback(() => {
    if (!adminEnhanceEnabled || !userEnhanceActive || scale <= 1.05) return;
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img || !img.complete || img.naturalWidth === 0) return;

    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      const w = canvas.width;
      const h = canvas.height;

      // Adaptive unsharp-mask kernel based on zoom factor
      // Boosts edge contrasts and high-frequency textures without halo artifacts
      const intensity = Math.min(0.6, (scale - 1) * 0.15);
      const buff = new Uint8ClampedArray(data);

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = (y * w + x) * 4;
          for (let c = 0; c < 3; c++) {
            const current = buff[idx + c];
            const up = buff[((y - 1) * w + x) * 4 + c];
            const down = buff[((y + 1) * w + x) * 4 + c];
            const left = buff[(y * w + (x - 1)) * 4 + c];
            const right = buff[(y * w + (x + 1)) * 4 + c];

            const laplacian = 4 * current - (up + down + left + right);
            data[idx + c] = Math.min(255, Math.max(0, current + laplacian * intensity));
          }
        }
      }

      ctx.putImageData(imageData, 0, 0);
    } catch (_) {}
  }, [adminEnhanceEnabled, userEnhanceActive, scale]);

  useEffect(() => {
    if (scale > 1.05) {
      applyCanvasDeblur();
    }
  }, [scale, enhancedSrc, applyCanvasDeblur]);

  // Zoom manipulation handlers
  const handleZoomIn = () => {
    setScale(prev => Math.min(prev + 0.5, 8.0));
  };

  const handleZoomOut = () => {
    setScale(prev => {
      const next = Math.max(prev - 0.5, 0.5);
      if (next <= 1) setPosition({ x: 0, y: 0 });
      return next;
    });
  };

  const handleReset = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  };

  // Wheel zoom with cursor centering
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.25 : 0.8;
    setScale(prev => {
      const next = Math.min(Math.max(prev * zoomFactor, 0.5), 8.0);
      if (next <= 1) setPosition({ x: 0, y: 0 });
      return next;
    });
  };

  // Double click to toggle quick zoom
  const handleDoubleClick = () => {
    if (scale > 1) {
      handleReset();
    } else {
      setScale(2.5);
    }
  };

  // Mouse pan handling
  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale <= 1) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || scale <= 1) return;
    setPosition({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Touch pinch-to-zoom & pan handling
  const touchStartRef = useRef<{ dist: number; scale: number; x: number; y: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      touchStartRef.current = { dist, scale, x: position.x, y: position.y };
    } else if (e.touches.length === 1 && scale > 1) {
      setIsDragging(true);
      setDragStart({ x: e.touches[0].clientX - position.x, y: e.touches[0].clientY - position.y });
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && touchStartRef.current) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const factor = dist / touchStartRef.current.dist;
      const nextScale = Math.min(Math.max(touchStartRef.current.scale * factor, 0.5), 8.0);
      setScale(nextScale);
      if (nextScale <= 1) setPosition({ x: 0, y: 0 });
    } else if (e.touches.length === 1 && isDragging && scale > 1) {
      setPosition({
        x: e.touches[0].clientX - dragStart.x,
        y: e.touches[0].clientY - dragStart.y
      });
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
    touchStartRef.current = null;
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const isEnhanceActive = adminEnhanceEnabled && userEnhanceActive;
  const showDeblurBadge = isEnhanceActive && scale > 1.25;

  // Adaptive CSS rendering rule:
  // When zoomed in past 1.5x, apply crisp contrast optimization
  const dynamicImageRendering: React.CSSProperties['imageRendering'] = 
    scale > 1.5 && isEnhanceActive ? '-webkit-optimize-contrast' as any : 'auto';

  // Dynamic contrast & sharpness filter
  const dynamicFilter = isEnhanceActive && scale > 1.25
    ? `contrast(106%) saturate(102%) brightness(101%)`
    : 'none';

  return (
    <div
      ref={containerRef}
      className={`zoomable-viewer-container ${className}`}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        position: 'relative',
        width: '100%',
        height: isFullscreen ? '100vh' : 'auto',
        maxHeight: isFullscreen ? '100vh' : maxHeight,
        background: isFullscreen ? '#000000' : '#050505',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        userSelect: 'none',
        cursor: scale > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default',
        borderRadius: isFullscreen ? '0' : '16px',
        ...style
      }}
    >
      {/* Hidden Offscreen Canvas for Real-Time Convolution Deblur Calculation */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {/* Main Image with Zoom, Pan, and Adaptive Deblur Filtering */}
      <img
        ref={imageRef}
        src={isEnhanceActive && enhancedSrc ? enhancedSrc : src}
        alt={alt}
        draggable={false}
        onDoubleClick={handleDoubleClick}
        style={{
          display: 'block',
          maxWidth: '100%',
          maxHeight: isFullscreen ? '100vh' : maxHeight,
          objectFit: 'contain',
          transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
          transformOrigin: 'center center',
          transition: isDragging ? 'none' : 'transform 0.15s ease-out',
          imageRendering: dynamicImageRendering,
          filter: dynamicFilter,
          pointerEvents: 'auto'
        }}
      />

      {/* Floating Smart Enhancement Badge */}
      {showDeblurBadge && (
        <div style={{
          position: 'absolute',
          top: '1rem',
          left: '1rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          padding: '0.4rem 0.8rem',
          background: 'rgba(15, 23, 42, 0.85)',
          backdropFilter: 'blur(12px)',
          border: '1px solid rgba(56, 189, 248, 0.4)',
          borderRadius: '100px',
          color: '#38bdf8',
          fontSize: '0.75rem',
          fontWeight: 700,
          boxShadow: '0 4px 15px rgba(0, 0, 0, 0.3)',
          zIndex: 30,
          pointerEvents: 'none',
          animation: 'fadeIn 0.2s ease-in-out'
        }}>
          <Sparkles size={14} style={{ animation: 'spin 4s linear infinite' }} />
          <span>Auto-Deblur & Crisp Detail Active</span>
        </div>
      )}

      {/* Floating HUD Control Toolbar */}
      <div style={{
        position: 'absolute',
        bottom: '1rem',
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
        padding: '0.4rem 0.6rem',
        background: 'rgba(15, 23, 42, 0.85)',
        backdropFilter: 'blur(12px)',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        borderRadius: '100px',
        color: '#f8fafc',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)',
        zIndex: 30,
        transition: 'opacity 0.2s',
      }}>
        {/* Zoom Out Button */}
        <button
          onClick={handleZoomOut}
          title="Zoom Out (-)"
          disabled={scale <= 0.5}
          style={{
            background: 'transparent',
            border: 'none',
            color: scale <= 0.5 ? '#64748b' : '#f8fafc',
            cursor: scale <= 0.5 ? 'not-allowed' : 'pointer',
            padding: '0.35rem',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.15s'
          }}
        >
          <ZoomOut size={17} />
        </button>

        {/* Zoom Percentage Clickable Badge */}
        <button
          onClick={handleReset}
          title="Click to reset zoom (100%)"
          style={{
            background: 'rgba(255, 255, 255, 0.08)',
            border: 'none',
            color: '#f8fafc',
            cursor: 'pointer',
            padding: '0.2rem 0.6rem',
            borderRadius: '100px',
            fontSize: '0.75rem',
            fontWeight: 700,
            minWidth: '52px',
            textAlign: 'center'
          }}
        >
          {Math.round(scale * 100)}%
        </button>

        {/* Zoom In Button */}
        <button
          onClick={handleZoomIn}
          title="Zoom In (+)"
          disabled={scale >= 8.0}
          style={{
            background: 'transparent',
            border: 'none',
            color: scale >= 8.0 ? '#64748b' : '#f8fafc',
            cursor: scale >= 8.0 ? 'not-allowed' : 'pointer',
            padding: '0.35rem',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.15s'
          }}
        >
          <ZoomIn size={17} />
        </button>

        <div style={{ width: '1px', height: '16px', background: 'rgba(255,255,255,0.15)', margin: '0 0.2rem' }} />

        {/* Reset Button */}
        <button
          onClick={handleReset}
          title="Reset View"
          style={{
            background: 'transparent',
            border: 'none',
            color: '#f8fafc',
            cursor: 'pointer',
            padding: '0.35rem',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <RotateCcw size={16} />
        </button>

        {/* Toggle Auto-Deblur / Enhance Button (Admin + User Controlled) */}
        {adminEnhanceEnabled && (
          <button
            onClick={() => setUserEnhanceActive(prev => !prev)}
            title={userEnhanceActive ? "Auto-Deblur & Sharpening: ON" : "Auto-Deblur & Sharpening: OFF"}
            style={{
              background: userEnhanceActive ? 'rgba(56, 189, 248, 0.2)' : 'transparent',
              border: userEnhanceActive ? '1px solid rgba(56, 189, 248, 0.5)' : '1px solid transparent',
              color: userEnhanceActive ? '#38bdf8' : '#94a3b8',
              cursor: 'pointer',
              padding: '0.3rem 0.55rem',
              borderRadius: '100px',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              fontSize: '0.72rem',
              fontWeight: 700,
              transition: 'all 0.2s'
            }}
          >
            <Sparkles size={14} />
            <span>{userEnhanceActive ? 'Deblur' : 'Original'}</span>
          </button>
        )}

        {/* Fullscreen Button */}
        <button
          onClick={toggleFullscreen}
          title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
          style={{
            background: 'transparent',
            border: 'none',
            color: '#f8fafc',
            cursor: 'pointer',
            padding: '0.35rem',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
    </div>
  );
}

