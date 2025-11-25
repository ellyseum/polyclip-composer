
import React, { useRef, useEffect, useState } from 'react';
import { Page, Point } from '../types';
import { Plus } from 'lucide-react';
import { isPointInPolygon, sub, getBoundingBox } from '../utils/geometry';

interface PageViewProps {
  page: Page;
  pageIndex: number;
  totalPages: number;
  selectedShapeId: string | null;
  onSelectShape: (id: string | null) => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  onAddPage: () => void;
  onShapeCreate: (rect: { x: number; y: number; w: number; h: number }) => void;
  onEditShape: (shapeId: string) => void;
  onMoveShape: (shapeId: string, delta: Point) => void;
  onInteractionStart: () => void; // For undo history
  onPageUpdate: (updates: Partial<Page>) => void;
}

// Fixed coordinate system for the page (1:2 ratio)
const PAGE_WIDTH = 800;
const PAGE_HEIGHT = 1600;

export const PageView: React.FC<PageViewProps> = ({
  page,
  pageIndex,
  totalPages,
  selectedShapeId,
  onSelectShape,
  onPrevPage,
  onNextPage,
  onAddPage,
  onShapeCreate,
  onEditShape,
  onMoveShape,
  onInteractionStart,
  onPageUpdate
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  
  // Interaction State
  const [interactionMode, setInteractionMode] = useState<'none' | 'drawing' | 'moving' | 'moving_background'>('none');
  const [activeShapeId, setActiveShapeId] = useState<string | null>(null);
  const [startPos, setStartPos] = useState<Point | null>(null);
  const [currentPos, setCurrentPos] = useState<Point | null>(null);
  const [startDragPos, setStartDragPos] = useState<Point | null>(null);
  const [currentDragDelta, setCurrentDragDelta] = useState<Point | null>(null);

  // Refs for tracking interactive state inside event listeners without closure staleness
  const startPosRef = useRef<Point | null>(null);
  const lastMousePosRef = useRef<Point | null>(null);
  const isSpacePressedRef = useRef(false);
  const startPageOffsetRef = useRef<Point>({ x: 0, y: 0 });

  // Handle Resize to fit page in view
  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current) {
        const { width, height } = containerRef.current.getBoundingClientRect();
        const padding = 40;
        const availW = width - padding * 2;
        const availH = height - padding * 2;
        
        const scaleW = availW / PAGE_WIDTH;
        const scaleH = availH / PAGE_HEIGHT;
        
        setScale(Math.min(scaleW, scaleH));
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Track Spacebar State
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if (e.code === 'Space') isSpacePressedRef.current = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'Space') isSpacePressedRef.current = false;
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Reset transform
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Draw Page Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);

    if (page.backgroundImage) {
        const img = page.backgroundImage;
        const imgRatio = img.width / img.height;
        const pageRatio = PAGE_WIDTH / PAGE_HEIGHT;
        let dw, dh;

        if (imgRatio > pageRatio) {
            dh = PAGE_HEIGHT;
            dw = dh * imgRatio;
        } else {
            dw = PAGE_WIDTH;
            dh = dw / imgRatio;
        }

        const s = page.imageScale || 1;
        const finalW = dw * s;
        const finalH = dh * s;

        // Base center position (image centered on page)
        const baseX = (PAGE_WIDTH - finalW) / 2;
        const baseY = (PAGE_HEIGHT - finalH) / 2;

        // Apply Offset
        const x = baseX + (page.imageOffset?.x || 0);
        const y = baseY + (page.imageOffset?.y || 0);

        ctx.drawImage(img, x, y, finalW, finalH);
    } else {
        // Placeholder grid
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for(let i=0; i<=PAGE_WIDTH; i+=100) { ctx.moveTo(i,0); ctx.lineTo(i,PAGE_HEIGHT); }
        for(let i=0; i<=PAGE_HEIGHT; i+=100) { ctx.moveTo(0,i); ctx.lineTo(PAGE_WIDTH,i); }
        ctx.stroke();
    }

    // 2. Draw Shapes
    page.shapes.forEach(shape => {
        const isBeingMoved = interactionMode === 'moving' && activeShapeId === shape.id;
        const isSelected = selectedShapeId === shape.id;
        
        ctx.save();
        if (isBeingMoved) ctx.globalAlpha = 0.5;

        // Path
        ctx.beginPath();
        if (shape.vertices.length > 0) {
            ctx.moveTo(shape.vertices[0].x, shape.vertices[0].y);
            for (let i = 1; i < shape.vertices.length; i++) {
                ctx.lineTo(shape.vertices[i].x, shape.vertices[i].y);
            }
            ctx.closePath();
        }

        // Clip & Background
        ctx.save();
        ctx.clip();
        if (shape.globalStyle.backgroundImage) {
            const img = shape.globalStyle.backgroundImage;
            const imgRatio = img.width / img.height;
            const canvasRatio = PAGE_WIDTH / PAGE_HEIGHT;
            let renderW, renderH;
            if (imgRatio > canvasRatio) {
                renderH = PAGE_HEIGHT;
                renderW = PAGE_HEIGHT * imgRatio;
            } else {
                renderW = PAGE_WIDTH;
                renderH = PAGE_WIDTH / imgRatio;
            }
            const s = shape.globalStyle.imageScale || 1;
            const scaledW = renderW * s;
            const scaledH = renderH * s;
            const offsetX = (PAGE_WIDTH - scaledW) / 2;
            const offsetY = (PAGE_HEIGHT - scaledH) / 2;
            const finalX = offsetX + shape.globalStyle.imageOffset.x;
            const finalY = offsetY + shape.globalStyle.imageOffset.y;
            ctx.drawImage(img, finalX, finalY, scaledW, scaledH);
        } else {
            ctx.fillStyle = shape.globalStyle.fillColor;
            ctx.fill();
        }
        ctx.restore();

        // Stroke
        if (shape.vertices.length > 1) {
            for (let i = 0; i < shape.vertices.length; i++) {
                const start = shape.vertices[i];
                const end = shape.vertices[(i + 1) % shape.vertices.length];
                const style = shape.edgeStyles[i];
                if (!style.isTransparent) {
                    ctx.beginPath();
                    ctx.moveTo(start.x, start.y);
                    ctx.lineTo(end.x, end.y);
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                    ctx.lineWidth = style.strokeWidth;
                    ctx.strokeStyle = style.strokeColor;
                    ctx.stroke();
                }
            }
        }
        
        // Selection Halo
        if (isSelected && !isBeingMoved) {
            ctx.beginPath();
            if (shape.vertices.length > 0) {
                ctx.moveTo(shape.vertices[0].x, shape.vertices[0].y);
                for (let i = 1; i < shape.vertices.length; i++) {
                    ctx.lineTo(shape.vertices[i].x, shape.vertices[i].y);
                }
                ctx.closePath();
            }
            ctx.lineWidth = 3 / scale;
            ctx.strokeStyle = '#6366f1'; // Indigo 500
            ctx.stroke();
        }
        
        ctx.restore();
    });

    // 3. Draw Ghost Bounding Box (Moving)
    if (interactionMode === 'moving' && activeShapeId && currentDragDelta) {
        const movingShape = page.shapes.find(s => s.id === activeShapeId);
        if (movingShape) {
            const bbox = getBoundingBox(movingShape.vertices);
            const gx = bbox.x + currentDragDelta.x;
            const gy = bbox.y + currentDragDelta.y;

            ctx.save();
            ctx.strokeStyle = '#4f46e5';
            ctx.lineWidth = 2;
            ctx.setLineDash([8, 6]);
            ctx.strokeRect(gx, gy, bbox.w, bbox.h);
            
            ctx.fillStyle = '#4f46e5';
            ctx.beginPath();
            ctx.arc(gx + bbox.w/2, gy + bbox.h/2, 4, 0, Math.PI*2);
            ctx.fill();
            
            ctx.restore();
        }
    }

    // 4. Draw Drag Selection (Creation)
    if (interactionMode === 'drawing' && startPos && currentPos) {
        const x = Math.min(startPos.x, currentPos.x);
        const y = Math.min(startPos.y, currentPos.y);
        const w = Math.abs(currentPos.x - startPos.x);
        const h = Math.abs(currentPos.y - startPos.y);

        ctx.fillStyle = 'rgba(79, 70, 229, 0.2)'; 
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#4f46e5';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(x, y, w, h);
        ctx.setLineDash([]);
    }

  }, [page, scale, interactionMode, startPos, currentPos, activeShapeId, currentDragDelta, selectedShapeId]);

  // --- Input Handling using Global Listeners for robust Dragging ---

  // Helper to get mouse position relative to canvas content, even if mouse is outside
  const getPos = (clientX: number, clientY: number) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / scale,
      y: (clientY - rect.top) / scale
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const pos = getPos(e.clientX, e.clientY);
    lastMousePosRef.current = pos;
    
    // Check if hitting a shape (reverse order for z-index)
    let hitShapeId = null;
    for (let i = page.shapes.length - 1; i >= 0; i--) {
        const shape = page.shapes[i];
        if (shape.vertices.length >= 3 && isPointInPolygon(pos, shape.vertices)) {
            hitShapeId = shape.id;
            break;
        }
    }

    // Special: Alt Key + Mouse Down on Background = Move Background
    // Ignore shape clicks if Alt is held, unless we want to support alt+click on shape for something else.
    // For now, if Alt is held, we assume background manipulation if hitting nothing or hitting background.
    // Actually, even if hitting a shape, if user wants to move page BG, Alt is a good override.
    if (e.altKey) {
        if (page.backgroundImage) {
            onInteractionStart();
            setInteractionMode('moving_background');
            startPosRef.current = pos; // reuse for delta calc
            startPageOffsetRef.current = page.imageOffset || { x: 0, y: 0 };
            return;
        }
    }

    if (hitShapeId) {
        // Selection
        onSelectShape(hitShapeId);

        // Prepare for move
        onInteractionStart();
        setInteractionMode('moving');
        setActiveShapeId(hitShapeId);
        setStartDragPos(pos);
        setCurrentDragDelta({ x: 0, y: 0 });
    } else {
        // Deselect
        onSelectShape(null);
        
        // Prepare for drawing
        onInteractionStart();
        setInteractionMode('drawing');
        startPosRef.current = pos;
        setStartPos(pos);
        setCurrentPos(pos);
    }
  };

  // Attach global listeners when dragging starts
  useEffect(() => {
    if (interactionMode === 'none') return;

    const handleWindowMouseMove = (e: MouseEvent) => {
        const pos = getPos(e.clientX, e.clientY);
        const lastPos = lastMousePosRef.current || pos;
        const dx = pos.x - lastPos.x;
        const dy = pos.y - lastPos.y;
        lastMousePosRef.current = pos;

        if (interactionMode === 'drawing') {
            setCurrentPos(pos);
            
            // If space is held, move the start position by the mouse delta
            if (isSpacePressedRef.current && startPosRef.current) {
                const newStart = { 
                    x: startPosRef.current.x + dx, 
                    y: startPosRef.current.y + dy 
                };
                startPosRef.current = newStart;
                setStartPos(newStart);
            }
        } else if (interactionMode === 'moving' && startDragPos) {
            const delta = sub(pos, startDragPos);
            setCurrentDragDelta(delta);
        } else if (interactionMode === 'moving_background') {
            // Apply delta to page offset
            // We use startPosRef as the 'start drag point' effectively
            // But here we are processing delta per frame is fine if we update React state, 
            // but for smoother perf, we might want to accumulate delta relative to start.
            // Let's use the accumulated approach similar to shape moving but update state directly here
            // because background doesn't have a ghost mode, it updates live.
            
            if (startPosRef.current) {
                // Calculate total delta from start
                const totalDx = pos.x - startPosRef.current.x;
                const totalDy = pos.y - startPosRef.current.y;
                
                onPageUpdate({
                    imageOffset: {
                        x: startPageOffsetRef.current.x + totalDx,
                        y: startPageOffsetRef.current.y + totalDy
                    }
                });
            }
        }
    };

    const handleWindowMouseUp = (e: MouseEvent) => {
        if (interactionMode === 'drawing' && startPosRef.current) {
            const endPos = getPos(e.clientX, e.clientY);
            const start = startPosRef.current;
            const x = Math.min(start.x, endPos.x);
            const y = Math.min(start.y, endPos.y);
            const w = Math.abs(endPos.x - start.x);
            const h = Math.abs(endPos.y - start.y);

            if (w > 20 && h > 20) {
                onShapeCreate({ x, y, w, h });
            }
        }
        else if (interactionMode === 'moving' && activeShapeId && startDragPos) {
            const endPos = getPos(e.clientX, e.clientY);
            const delta = sub(endPos, startDragPos);
            if (Math.abs(delta.x) > 0 || Math.abs(delta.y) > 0) {
                onMoveShape(activeShapeId, delta);
            }
        }

        // Reset
        setInteractionMode('none');
        setActiveShapeId(null);
        setStartPos(null);
        setCurrentPos(null);
        setStartDragPos(null);
        setCurrentDragDelta(null);
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
        window.removeEventListener('mousemove', handleWindowMouseMove);
        window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [interactionMode, startDragPos, activeShapeId, scale]); 

  const handleDoubleClick = (e: React.MouseEvent) => {
      const pos = getPos(e.clientX, e.clientY);
      for (let i = page.shapes.length - 1; i >= 0; i--) {
          const shape = page.shapes[i];
          if (shape.vertices.length >= 3 && isPointInPolygon(pos, shape.vertices)) {
              onEditShape(shape.id);
              return;
          }
      }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-100 relative">
      
      {/* Main Canvas Area */}
      <div ref={containerRef} className="flex-1 flex items-center justify-center p-8 overflow-hidden">
        <div 
            className="bg-white shadow-2xl relative select-none"
            style={{ 
                width: PAGE_WIDTH * scale, 
                height: PAGE_HEIGHT * scale,
            }}
        >
            <canvas
                ref={canvasRef}
                width={PAGE_WIDTH}
                height={PAGE_HEIGHT}
                className={`w-full h-full ${
                    interactionMode === 'moving' || interactionMode === 'moving_background' ? 'cursor-grabbing' : 'cursor-crosshair'
                }`}
                onMouseDown={handleMouseDown}
                onDoubleClick={handleDoubleClick}
            />
            {page.shapes.length === 0 && interactionMode === 'none' && !page.backgroundImage && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-40">
                    <div className="text-center">
                        <p className="text-2xl font-bold text-slate-400">Empty Page</p>
                        <p className="text-slate-400">Click and drag to create a shape</p>
                    </div>
                </div>
            )}
        </div>
      </div>

      {/* Footer Navigation */}
      <div className="h-16 bg-white border-t border-slate-200 flex items-center justify-between px-6 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] z-10">
        <div className="font-bold text-slate-700 text-lg">Page View</div>
        <div className="flex items-center gap-4">
            <button 
                onClick={onPrevPage} 
                disabled={pageIndex === 0}
                className="px-3 py-1.5 rounded hover:bg-slate-100 disabled:opacity-30 font-medium text-slate-600"
            >
                Previous
            </button>
            <span className="text-sm font-mono text-slate-500 bg-slate-50 px-3 py-1 rounded border">
                Page {pageIndex + 1} of {totalPages}
            </span>
            <button 
                onClick={onNextPage} 
                disabled={pageIndex === totalPages - 1}
                className="px-3 py-1.5 rounded hover:bg-slate-100 disabled:opacity-30 font-medium text-slate-600"
            >
                Next
            </button>
            <div className="h-6 w-px bg-slate-200 mx-2"></div>
            <button 
                onClick={onAddPage}
                className="flex items-center gap-2 px-3 py-1.5 bg-indigo-600 text-white rounded hover:bg-indigo-700 transition-colors shadow-sm"
            >
                <Plus size={16} />
                <span>New Page</span>
            </button>
        </div>
      </div>
    </div>
  );
};
