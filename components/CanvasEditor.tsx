import React, { useRef, useEffect, useState } from 'react';
import { Point, ShapeStyle, EdgeStyle, SelectionState, PolyShape } from '../types';
import { distance, closestPointOnSegment, isPointNearLineSegment, isPointInPolygon } from '../utils/geometry';
import { ArrowLeft } from 'lucide-react';

interface CanvasEditorProps {
  globalStyle: ShapeStyle;
  edgeStyles: EdgeStyle[];
  vertices: Point[];
  otherShapes: PolyShape[]; // Added to render context
  setVertices: (v: Point[]) => void;
  selection: SelectionState;
  setSelection: (s: SelectionState) => void;
  onAddVertex: (pt: Point, edgeIndex: number) => void;
  onGlobalStyleChange: (style: ShapeStyle) => void;
  onBack: () => void;
  onInteractionStart: () => void;
  onSwitchShape: (shapeId: string) => void;
}

// Visual constants
const HANDLE_RADIUS_PX = 8;
const HOVER_COLOR = '#818cf8'; 
const SELECTION_COLOR = '#4f46e5';
const HIT_TOLERANCE_PX = 10;
const PAGE_WIDTH = 800;
const PAGE_HEIGHT = 1600;

export const CanvasEditor: React.FC<CanvasEditorProps> = ({
  globalStyle,
  edgeStyles,
  vertices,
  otherShapes,
  setVertices,
  selection,
  setSelection,
  onAddVertex,
  onGlobalStyleChange,
  onBack,
  onInteractionStart,
  onSwitchShape
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  const [isDragging, setIsDragging] = useState(false);
  const [lastMousePos, setLastMousePos] = useState<Point | null>(null);
  const [hoveredElement, setHoveredElement] = useState<{ type: 'vertex' | 'edge' | 'face', index: number, point?: Point } | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        const { width, height } = containerRef.current.getBoundingClientRect();
        const padding = 40;
        const availW = width - padding * 2;
        const availH = height - padding * 2;
        const s = Math.min(availW / PAGE_WIDTH, availH / PAGE_HEIGHT);
        setScale(s);
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw Context "Page" border
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1 / scale;
    ctx.setLineDash([5 / scale, 5 / scale]);
    ctx.strokeRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
    ctx.setLineDash([]);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);

    // --- 0. Draw Ghost Shapes (Context) ---
    otherShapes.forEach(shape => {
       if (shape.vertices.length < 2) return;
       ctx.beginPath();
       ctx.moveTo(shape.vertices[0].x, shape.vertices[0].y);
       for(let i=1; i<shape.vertices.length; i++) ctx.lineTo(shape.vertices[i].x, shape.vertices[i].y);
       ctx.closePath();
       
       // "Transparent and greyed out"
       ctx.fillStyle = '#cbd5e1'; // Light grey
       ctx.globalAlpha = 0.4;
       ctx.fill();
       
       ctx.strokeStyle = '#94a3b8'; // Darker grey stroke
       ctx.lineWidth = 2;
       ctx.stroke();
       
       ctx.globalAlpha = 1.0; // Reset
    });


    // --- 1. Draw Active Shape Background Content (Clipped) ---
    if (vertices.length >= 3) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(vertices[0].x, vertices[0].y);
      for (let i = 1; i < vertices.length; i++) {
        ctx.lineTo(vertices[i].x, vertices[i].y);
      }
      ctx.closePath();
      
      if (selection.type === 'shape' || (hoveredElement?.type === 'face')) {
          ctx.shadowColor = SELECTION_COLOR;
          ctx.shadowBlur = 15;
          ctx.fill(); 
          ctx.shadowBlur = 0; 
      }

      ctx.clip();

      if (globalStyle.backgroundImage) {
        const img = globalStyle.backgroundImage;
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
        const s = globalStyle.imageScale || 1;
        const scaledW = renderW * s;
        const scaledH = renderH * s;
        const offsetX = (PAGE_WIDTH - scaledW) / 2;
        const offsetY = (PAGE_HEIGHT - scaledH) / 2;
        const finalX = offsetX + globalStyle.imageOffset.x;
        const finalY = offsetY + globalStyle.imageOffset.y;
        ctx.drawImage(img, finalX, finalY, scaledW, scaledH);
      } else {
        ctx.fillStyle = globalStyle.fillColor;
        ctx.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
      }
      ctx.restore();
    }

    // --- 2. Draw Edges Individually ---
    if (vertices.length >= 2) {
      for (let i = 0; i < vertices.length; i++) {
        const start = vertices[i];
        const end = vertices[(i + 1) % vertices.length];
        const style = edgeStyles[i] || { strokeColor: '#000', strokeWidth: 1 };
        
        const isSelected = selection.type === 'edge' && selection.index === i;
        const isHovered = hoveredElement?.type === 'edge' && hoveredElement.index === i;

        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (isSelected || isHovered) {
             ctx.save();
             ctx.lineWidth = style.strokeWidth + (6 / scale);
             ctx.strokeStyle = isSelected ? SELECTION_COLOR : HOVER_COLOR;
             ctx.globalAlpha = 0.5;
             ctx.stroke();
             ctx.restore();
        }

        if (!style.isTransparent) {
            ctx.lineWidth = style.strokeWidth;
            ctx.strokeStyle = style.strokeColor;
            ctx.stroke();
        }
      }
    }

    // --- 3. Draw Vertices (Handles) ---
    const handleRadius = HANDLE_RADIUS_PX / scale;

    vertices.forEach((v, i) => {
      const isSelected = selection.type === 'vertex' && selection.index === i;
      const isHovered = hoveredElement?.type === 'vertex' && hoveredElement.index === i;
      
      ctx.beginPath();
      const r = (isSelected || isHovered) ? handleRadius * 1.3 : handleRadius;
      ctx.arc(v.x, v.y, r, 0, Math.PI * 2);
      
      if (isSelected) ctx.fillStyle = SELECTION_COLOR;
      else if (isHovered) ctx.fillStyle = HOVER_COLOR;
      else ctx.fillStyle = '#fff';
      
      ctx.fill();
      
      ctx.strokeStyle = (isSelected || isHovered) ? '#fff' : '#64748b'; 
      ctx.lineWidth = 2 / scale;
      ctx.stroke();
      
      if (isSelected) {
          ctx.shadowColor = 'rgba(0,0,0,0.2)';
          ctx.shadowBlur = 4;
          ctx.stroke(); 
          ctx.shadowColor = 'transparent';
      }
    });

  }, [scale, vertices, edgeStyles, globalStyle, selection, hoveredElement, otherShapes]);


  const getMousePos = (e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / scale,
      y: (e.clientY - rect.top) / scale,
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const pos = getMousePos(e);
    const hitThreshold = HIT_TOLERANCE_PX / scale;

    // 1. Check Vertex Click
    const clickedVertexIndex = vertices.findIndex(v => distance(v, pos) <= hitThreshold);
    if (clickedVertexIndex !== -1) {
      onInteractionStart(); // Commit history
      setSelection({ type: 'vertex', index: clickedVertexIndex });
      setIsDragging(true);
      setLastMousePos(pos);
      return;
    }

    // 2. Check Edge Click
    let closestEdgeIdx = -1;
    let closestDist = hitThreshold;
    let clickPointOnEdge = null;

    for (let i = 0; i < vertices.length; i++) {
        const a = vertices[i];
        const b = vertices[(i + 1) % vertices.length];
        
        if (isPointNearLineSegment(pos, a, b, closestDist)) {
            const proj = closestPointOnSegment(pos, a, b);
            const d = distance(pos, proj);
            if (d < closestDist) {
                closestDist = d;
                closestEdgeIdx = i;
                clickPointOnEdge = proj;
            }
        }
    }

    if ((e.metaKey || e.ctrlKey) && closestEdgeIdx !== -1 && clickPointOnEdge) {
        onInteractionStart();
        onAddVertex(clickPointOnEdge, closestEdgeIdx);
        setIsDragging(true);
        setLastMousePos(pos);
        return;
    }

    if (closestEdgeIdx !== -1) {
        setSelection({ type: 'edge', index: closestEdgeIdx });
        return;
    }

    // 3. Check Shape Body
    if (vertices.length >= 3 && isPointInPolygon(pos, vertices)) {
         onInteractionStart();
         setSelection({ type: 'shape', index: null });
         setIsDragging(true);
         setLastMousePos(pos);
         return;
    }

    // 4. Check Context Shapes (Switching)
    // Iterate backwards (assuming later in array = higher z-index in page view logic)
    for (let i = otherShapes.length - 1; i >= 0; i--) {
        const s = otherShapes[i];
        if (s.vertices.length >= 3 && isPointInPolygon(pos, s.vertices)) {
             onSwitchShape(s.id);
             return;
        }
    }

    setSelection({ type: 'shape', index: null });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const pos = getMousePos(e);
    const canvas = canvasRef.current;
    const hitThreshold = HIT_TOLERANCE_PX / scale;

    if (isDragging && lastMousePos) {
      const dx = pos.x - lastMousePos.x;
      const dy = pos.y - lastMousePos.y;

      if (selection.type === 'vertex' && selection.index !== null) {
          const newVertices = [...vertices];
          newVertices[selection.index] = pos;
          setVertices(newVertices);
      } 
      else if (selection.type === 'shape') {
         onGlobalStyleChange({
             ...globalStyle,
             imageOffset: {
                 x: globalStyle.imageOffset.x + dx,
                 y: globalStyle.imageOffset.y + dy
             }
         });
      }
      setLastMousePos(pos);
      return;
    }

    if (!canvas) return;
    
    // Hover Logic (unchanged visual only)
    const hoverVertexIdx = vertices.findIndex(v => distance(v, pos) <= hitThreshold);
    if (hoverVertexIdx !== -1) {
        setHoveredElement({ type: 'vertex', index: hoverVertexIdx });
        canvas.style.cursor = 'move';
        return;
    }

    let closestEdgeIdx = -1;
    let closestDist = hitThreshold;
    let edgeProj = null;

    for (let i = 0; i < vertices.length; i++) {
        const a = vertices[i];
        const b = vertices[(i + 1) % vertices.length];
        if (isPointNearLineSegment(pos, a, b, closestDist)) {
            const proj = closestPointOnSegment(pos, a, b);
            const d = distance(pos, proj);
            if (d < closestDist) {
                closestDist = d;
                closestEdgeIdx = i;
                edgeProj = proj;
            }
        }
    }

    if (closestEdgeIdx !== -1) {
        setHoveredElement({ type: 'edge', index: closestEdgeIdx, point: edgeProj! });
        canvas.style.cursor = (e.metaKey || e.ctrlKey) ? 'copy' : 'pointer'; 
        return;
    }
    
    if (vertices.length >= 3 && isPointInPolygon(pos, vertices)) {
        setHoveredElement({ type: 'face', index: 0 });
        canvas.style.cursor = 'move'; 
        return;
    }
    
    setHoveredElement(null);
    canvas.style.cursor = 'default';
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    setLastMousePos(null);
  };
  
  const handleDoubleClick = (e: React.MouseEvent) => {
      const pos = getMousePos(e);
      // If double click is outside the shape, go back
      if (vertices.length >= 3 && !isPointInPolygon(pos, vertices)) {
          onBack();
      }
  };

  return (
    <div ref={containerRef} className="flex-1 relative overflow-hidden flex items-center justify-center p-8 bg-slate-200">
      <div className="absolute top-4 left-4 z-20">
        <button 
            onClick={onBack}
            className="flex items-center gap-2 bg-white px-4 py-2 rounded-full shadow-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold transition-transform hover:scale-105"
        >
            <ArrowLeft size={18} />
            Back to Page
        </button>
      </div>
      <div className="relative shadow-2xl border border-white/20 bg-white">
        <canvas
            ref={canvasRef}
            width={PAGE_WIDTH}
            height={PAGE_HEIGHT}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onDoubleClick={handleDoubleClick}
            className={`block touch-none ${isDragging && selection.type === 'shape' ? 'cursor-grabbing' : ''}`}
            style={{ width: PAGE_WIDTH * scale, height: PAGE_HEIGHT * scale }}
        />
      </div>
    </div>
  );
};