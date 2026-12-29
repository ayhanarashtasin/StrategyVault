"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileCode2,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";

export interface LightboxPayload {
  src: string;
  fallbackSrc?: string;
  title: string;
  subtitle?: string;
  chartUrl?: string;
  strategyId?: number;
  index?: number;
  total?: number;
}

interface ChartLightboxProps {
  payload: LightboxPayload | null;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onOpenDetails?: (id: number) => void;
}

interface ViewState {
  scale: number;
  tx: number;
  ty: number;
}

const MIN_SCALE = 0.5;
const MAX_SCALE = 8;

function clampScale(s: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));
}

export function ChartLightbox({
  payload,
  onClose,
  onPrev,
  onNext,
  onOpenDetails,
}: ChartLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const [view, setView] = useState<ViewState>({ scale: 1, tx: 0, ty: 0 });
  const [smooth, setSmooth] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [imgUrl, setImgUrl] = useState("");
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [failed, setFailed] = useState(false);

  const viewRef = useRef<ViewState>(view);
  viewRef.current = view;

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; tx: number; ty: number; moved: number } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    scale: number;
    tx: number;
    ty: number;
  } | null>(null);
  const justDraggedRef = useRef(false);

  const clampPan = useCallback((tx: number, ty: number, scale: number): { tx: number; ty: number } => {
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!stage) return { tx, ty };
    const sr = stage.getBoundingClientRect();
    const baseW = img ? img.offsetWidth || sr.width * 0.9 : sr.width * 0.9;
    const baseH = img ? img.offsetHeight || sr.height * 0.78 : sr.height * 0.78;
    const scaledW = baseW * scale;
    const scaledH = baseH * scale;
    const maxTx = Math.max(0, (scaledW + sr.width) / 2 - 120);
    const maxTy = Math.max(0, (scaledH + sr.height) / 2 - 120);
    return {
      tx: Math.max(-maxTx, Math.min(maxTx, tx)),
      ty: Math.max(-maxTy, Math.min(maxTy, ty)),
    };
  }, []);

  const getActualScale = useCallback((): number => {
    const img = imgRef.current;
    if (!img || !naturalSize.w || !img.offsetWidth) return 2.5;
    return clampScale(Math.max(1.5, Math.min(6, naturalSize.w / img.offsetWidth)));
  }, [naturalSize.w]);

  const applyView = useCallback((next: ViewState, useSmooth = false) => {
    const clamped = clampPan(next.tx, next.ty, next.scale);
    setSmooth(useSmooth);
    setView({ scale: next.scale, tx: clamped.tx, ty: clamped.ty });
  }, [clampPan]);

  const resetFit = useCallback(() => {
    setSmooth(true);
    setView({ scale: 1, tx: 0, ty: 0 });
  }, []);

  const zoomAt = useCallback(
    (targetScale: number, clientX?: number, clientY?: number, useSmooth = false) => {
      const stage = stageRef.current;
      const cur = viewRef.current;
      const newScale = clampScale(targetScale);
      if (!stage || clientX === undefined || clientY === undefined) {
        const ratio = newScale / cur.scale;
        applyView({ scale: newScale, tx: cur.tx * ratio, ty: cur.ty * ratio }, useSmooth);
        return;
      }
      const rect = stage.getBoundingClientRect();
      const dx = clientX - (rect.left + rect.width / 2);
      const dy = clientY - (rect.top + rect.height / 2);
      const ratio = newScale / cur.scale;
      const newTx = dx - (dx - cur.tx) * ratio;
      const newTy = dy - (dy - cur.ty) * ratio;
      applyView({ scale: newScale, tx: newTx, ty: newTy }, useSmooth);
    },
    [applyView]
  );

  // Open / close native top-layer <dialog>
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (payload) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [payload]);

  // Reset image & zoom state whenever payload.src changes
  useEffect(() => {
    if (!payload) return;
    setImgUrl(payload.src || payload.fallbackSrc || "");
    setFailed(false);
    setNaturalSize({ w: 0, h: 0 });
    setSmooth(false);
    setView({ scale: 1, tx: 0, ty: 0 });
    pointersRef.current.clear();
    dragStartRef.current = null;
    pinchStartRef.current = null;
  }, [payload]);

  // Close handler + Safari fallback for closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => onClose();
    dialog.addEventListener("close", handleClose);

    const hasClosedBy = "closedBy" in HTMLDialogElement.prototype;
    const handleBackdropClick = (event: MouseEvent) => {
      if (hasClosedBy || event.target !== dialog) return;
      if (justDraggedRef.current) return;
      dialog.close();
    };
    dialog.addEventListener("click", handleBackdropClick);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("click", handleBackdropClick);
    };
  }, [onClose]);

  // Native non-passive wheel listener for smooth cursor-anchored zoom & trackpad pinch
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !payload) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018));
      zoomAt(viewRef.current.scale * factor, e.clientX, e.clientY, false);
    };
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [payload, zoomAt]);

  // Keyboard shortcuts while lightbox is open
  useEffect(() => {
    if (!payload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomAt(viewRef.current.scale * 1.35, undefined, undefined, true);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        zoomAt(viewRef.current.scale / 1.35, undefined, undefined, true);
      } else if (e.key === "0") {
        e.preventDefault();
        resetFit();
      } else if (e.key === "1") {
        e.preventDefault();
        applyView({ scale: getActualScale(), tx: 0, ty: 0 }, true);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (viewRef.current.scale <= 1.05 && onPrev) onPrev();
        else applyView({ ...viewRef.current, tx: viewRef.current.tx + 100 }, true);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (viewRef.current.scale <= 1.05 && onNext) onNext();
        else applyView({ ...viewRef.current, tx: viewRef.current.tx - 100 }, true);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        applyView({ ...viewRef.current, ty: viewRef.current.ty + 100 }, true);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        applyView({ ...viewRef.current, ty: viewRef.current.ty - 100 }, true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [payload, zoomAt, resetFit, applyView, getActualScale, onPrev, onNext]);

  // Pointer Events: 1:1 pan + two-finger touch pinch
  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    // Let HUD buttons handle their own clicks
    if ((e.target as HTMLElement).closest("[data-lightbox-hud]")) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    justDraggedRef.current = false;

    if (pointersRef.current.size === 1) {
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        tx: viewRef.current.tx,
        ty: viewRef.current.ty,
        moved: 0,
      };
      pinchStartRef.current = null;
      setIsDragging(true);
      setSmooth(false);
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = {
        dist: Math.max(10, dist),
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
        scale: viewRef.current.scale,
        tx: viewRef.current.tx,
        ty: viewRef.current.ty,
      };
      dragStartRef.current = null;
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const stage = stageRef.current;
      if (!stage) return;
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const ps = pinchStartRef.current;
      const newScale = clampScale(ps.scale * (dist / ps.dist));
      const rect = stage.getBoundingClientRect();
      const startDx = ps.midX - (rect.left + rect.width / 2);
      const startDy = ps.midY - (rect.top + rect.height / 2);
      const curDx = midX - (rect.left + rect.width / 2);
      const curDy = midY - (rect.top + rect.height / 2);
      const ratio = newScale / ps.scale;
      const tx = curDx - (startDx - ps.tx) * ratio;
      const ty = curDy - (startDy - ps.ty) * ratio;
      applyView({ scale: newScale, tx, ty }, false);
      justDraggedRef.current = true;
      return;
    }

    if (pointersRef.current.size === 1 && dragStartRef.current) {
      const ds = dragStartRef.current;
      const dx = e.clientX - ds.x;
      const dy = e.clientY - ds.y;
      ds.moved = Math.max(ds.moved, Math.hypot(dx, dy));
      if (ds.moved >= 5) justDraggedRef.current = true;
      applyView({ scale: viewRef.current.scale, tx: ds.tx + dx, ty: ds.ty + dy }, false);
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const ds = dragStartRef.current;
    pointersRef.current.delete(e.pointerId);

    if (pointersRef.current.size === 0) {
      setIsDragging(false);
      pinchStartRef.current = null;
      dragStartRef.current = null;

      // Light-dismiss when clicking empty stage area without dragging
      if (ds && ds.moved < 5 && e.target === e.currentTarget) {
        dialogRef.current?.close();
      }
      if (justDraggedRef.current) {
        setTimeout(() => {
          justDraggedRef.current = false;
        }, 0);
      }
    } else if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      dragStartRef.current = {
        x: remaining.x,
        y: remaining.y,
        tx: viewRef.current.tx,
        ty: viewRef.current.ty,
        moved: 10,
      };
      pinchStartRef.current = null;
    }
  }

  function handleDoubleClick(e: React.MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("[data-lightbox-hud]")) return;
    if (viewRef.current.scale < 1.35) {
      const target = Math.min(3, getActualScale());
      zoomAt(target, e.clientX, e.clientY, true);
    } else {
      resetFit();
    }
  }

  const zoomPct = Math.round(view.scale * 100);
  const actualScale = getActualScale();

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, unknown>)}
      aria-label={payload ? `${payload.title} chart viewer` : "Chart viewer"}
      className="sv-lightbox"
    >
      {payload ? (
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={handleDoubleClick}
          className={`relative flex h-dvh w-screen select-none items-center justify-center overflow-hidden ${
            isDragging ? "cursor-grabbing" : "cursor-grab"
          }`}
          style={{ touchAction: "none" }}
        >
          {/* Floating Top HUD */}
          <div
            data-lightbox-hud="true"
            className="pointer-events-auto absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-slate-950/88 via-slate-950/55 to-transparent px-4 py-3 sm:px-6"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-white sm:text-base">
                  {payload.title}
                </h2>
                {payload.index !== undefined && payload.total !== undefined ? (
                  <span className="shrink-0 rounded-full bg-white/12 px-2 py-0.5 text-[11px] text-slate-200 tabular-nums">
                    {payload.index + 1} / {payload.total}
                  </span>
                ) : null}
              </div>
              {payload.subtitle ? (
                <p className="truncate text-[11px] text-slate-300">{payload.subtitle}</p>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {onOpenDetails && payload.strategyId ? (
                <button
                  type="button"
                  onClick={() => {
                    const id = payload.strategyId!;
                    dialogRef.current?.close();
                    onOpenDetails(id);
                  }}
                  className="press-feedback inline-flex h-10 items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/20 px-3.5 text-xs font-medium text-emerald-200 backdrop-blur-xl hover:bg-emerald-500/30"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Open Details &amp; Pine</span>
                  <span className="sm:hidden">Details</span>
                </button>
              ) : null}
              {payload.chartUrl ? (
                <a
                  href={payload.chartUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="press-feedback hidden h-10 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 text-xs font-medium text-slate-100 backdrop-blur-xl hover:bg-white/18 sm:inline-flex"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  TradingView
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label="Close chart viewer"
                className="press-feedback flex h-10 w-10 items-center justify-center rounded-full border border-white/18 bg-white/12 text-white backdrop-blur-xl hover:bg-white/22"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Left / Right Gallery Navigation Arrows */}
          {onPrev ? (
            <button
              type="button"
              data-lightbox-hud="true"
              onClick={onPrev}
              aria-label="Previous chart"
              className="press-feedback absolute left-3 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-slate-950/65 text-white backdrop-blur-xl hover:bg-slate-900/90 sm:left-5"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          ) : null}
          {onNext ? (
            <button
              type="button"
              data-lightbox-hud="true"
              onClick={onNext}
              aria-label="Next chart"
              className="press-feedback absolute right-3 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-slate-950/65 text-white backdrop-blur-xl hover:bg-slate-900/90 sm:right-5"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          ) : null}

          {/* Zoomable & Pannable Image Surface */}
          {failed || !imgUrl ? (
            <div className="rounded-2xl border border-white/15 bg-slate-950/80 px-8 py-12 text-center text-sm text-slate-300">
              Chart image could not be loaded.
            </div>
          ) : (
            <img
              ref={imgRef}
              src={imgUrl}
              alt={`${payload.title} full chart`}
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
              }}
              onError={() => {
                if (payload.fallbackSrc && imgUrl !== payload.fallbackSrc) {
                  setImgUrl(payload.fallbackSrc);
                } else {
                  setFailed(true);
                }
              }}
              className="max-h-[82dvh] max-w-[92vw] rounded-lg object-contain shadow-2xl will-change-transform"
              style={{
                transform: `translate3d(${view.tx}px, ${view.ty}px, 0) scale(${view.scale})`,
                transition: smooth ? "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)" : "none",
              }}
            />
          )}

          {/* Bottom-center Apple Glass Zoom & Pan Dock */}
          <div
            data-lightbox-hud="true"
            className="absolute inset-x-0 bottom-4 z-20 flex flex-col items-center gap-1.5 px-3"
          >
            <div className="flex items-center gap-1 rounded-full border border-white/16 bg-slate-950/78 px-2 py-1.5 shadow-2xl backdrop-blur-2xl">
              <button
                type="button"
                onClick={() => zoomAt(view.scale / 1.35, undefined, undefined, true)}
                aria-label="Zoom out"
                title="Zoom out (-)"
                className="press-feedback flex h-9 w-9 items-center justify-center rounded-full text-slate-200 hover:bg-white/14 hover:text-white"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span
                aria-live="polite"
                className="min-w-[54px] text-center font-mono text-xs font-semibold text-white tabular-nums"
              >
                {zoomPct}%
              </span>
              <button
                type="button"
                onClick={() => zoomAt(view.scale * 1.35, undefined, undefined, true)}
                aria-label="Zoom in"
                title="Zoom in (+)"
                className="press-feedback flex h-9 w-9 items-center justify-center rounded-full text-slate-200 hover:bg-white/14 hover:text-white"
              >
                <Plus className="h-4 w-4" />
              </button>

              <span className="mx-1 h-5 w-px bg-white/15" aria-hidden="true" />

              <button
                type="button"
                onClick={resetFit}
                title="Fit to screen (0)"
                className={`press-feedback inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs font-medium ${
                  Math.abs(view.scale - 1) < 0.03
                    ? "bg-white/16 text-white"
                    : "text-slate-300 hover:bg-white/12 hover:text-white"
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Fit
              </button>
              <button
                type="button"
                onClick={() => applyView({ scale: actualScale, tx: 0, ty: 0 }, true)}
                title={naturalSize.w ? `Original resolution: ${naturalSize.w}×${naturalSize.h}` : "Zoom to 1:1 pixels (1)"}
                className={`press-feedback inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs font-medium ${
                  Math.abs(view.scale - actualScale) < 0.08
                    ? "bg-emerald-500/25 text-emerald-200"
                    : "text-slate-300 hover:bg-white/12 hover:text-white"
                }`}
              >
                <Maximize2 className="h-3.5 w-3.5" />
                1:1
              </button>
            </div>
            <p className="hidden rounded-full bg-slate-950/60 px-3 py-1 text-[11px] text-slate-300 backdrop-blur-md sm:block">
              Scroll to zoom · Drag to pan · Double-click to toggle
              {naturalSize.w ? ` · ${naturalSize.w}×${naturalSize.h}px` : ""}
              {" · Esc to close"}
            </p>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
