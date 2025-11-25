
import React, { useState, useEffect, useCallback } from 'react';
import { CanvasEditor } from './components/CanvasEditor';
import { PageView } from './components/PageView';
import { Sidebar } from './components/Sidebar';
import { Point, ShapeStyle, EdgeStyle, SelectionState, Page, PolyShape } from './types';
import { Scissors } from 'lucide-react';
import { add } from './utils/geometry';

export default function App() {
  const [pages, setPages] = useState<Page[]>([
    { 
        id: '1', 
        backgroundImage: null, 
        imageOffset: { x: 0, y: 0 }, 
        imageScale: 1, 
        shapes: [] 
    }
  ]);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [editingShapeId, setEditingShapeId] = useState<string | null>(null);
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const [selection, setSelection] = useState<SelectionState>({ type: 'shape', index: null });

  // --- History State ---
  const [history, setHistory] = useState<Page[][]>([]);
  const [future, setFuture] = useState<Page[][]>([]);

  // Record history snapshot (call before modifying state)
  const recordHistory = useCallback(() => {
    // Deep copy current pages to history to ensure we store a snapshot, not a reference
    setHistory(prev => [...prev, pages]);
    setFuture([]);
  }, [pages]);

  const undo = useCallback(() => {
      if (history.length === 0) return;
      const previous = history[history.length - 1];
      const newHistory = history.slice(0, -1);
      
      setFuture(prev => [pages, ...prev]);
      setPages(previous);
      setHistory(newHistory);
  }, [history, pages]);

  const redo = useCallback(() => {
      if (future.length === 0) return;
      const next = future[0];
      const newFuture = future.slice(1);
      
      setHistory(prev => [...prev, pages]);
      setPages(next);
      setFuture(newFuture);
  }, [future, pages]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Undo: Ctrl+Z
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        undo();
      }
      // Redo: Ctrl+Shift+Z or Ctrl+Y
      if ((e.ctrlKey || e.metaKey) && ( (e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y' )) {
        e.preventDefault();
        e.stopPropagation();
        redo();
      }
      // Delete Vertex
      if ((e.key === 'Delete' || e.key === 'Backspace') && editingShapeId && selection.type === 'vertex') {
        handleDeleteVertex();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, editingShapeId, selection]);

  // --- Derived State ---
  const currentPage = pages[currentPageIndex];
  // Safe access to shape, fallback if it was undone
  const activeShape = editingShapeId 
    ? currentPage?.shapes.find(s => s.id === editingShapeId) || null
    : null;

  // Shapes that are NOT being edited (for ghost view in editor)
  const otherShapes = currentPage?.shapes.filter(s => s.id !== editingShapeId) || [];

  // If we are in editing mode but the shape doesn't exist (e.g. undone), exit editing mode
  useEffect(() => {
    if (editingShapeId && !activeShape) {
        setEditingShapeId(null);
    }
  }, [activeShape, editingShapeId]);

  // --- Actions ---

  const handleAddPage = () => {
    recordHistory();
    setPages(prev => [
        ...prev, 
        { 
            id: (prev.length + 1).toString(), 
            backgroundImage: null, 
            imageOffset: { x: 0, y: 0 },
            imageScale: 1,
            shapes: [] 
        }
    ]);
    setCurrentPageIndex(pages.length);
  };

  const handlePrevPage = () => setCurrentPageIndex(p => Math.max(0, p - 1));
  const handleNextPage = () => setCurrentPageIndex(p => Math.min(pages.length - 1, p + 1));

  const handleUpdatePage = (updates: Partial<Page>) => {
    setPages(prev => {
        const newPages = [...prev];
        // Ensure we preserve existing properties like shapes
        newPages[currentPageIndex] = { ...newPages[currentPageIndex], ...updates };
        return newPages;
    });
  };

  const handleCreateShape = (rect: { x: number, y: number, w: number, h: number }) => {
    recordHistory();
    const newShape: PolyShape = {
        id: Date.now().toString(),
        name: `Shape ${currentPage.shapes.length + 1}`,
        vertices: [
            { x: rect.x, y: rect.y },
            { x: rect.x + rect.w, y: rect.y },
            { x: rect.x + rect.w, y: rect.y + rect.h },
            { x: rect.x, y: rect.y + rect.h },
        ],
        globalStyle: {
            strokeColor: '#334155',
            strokeWidth: 4,
            fillColor: '#e2e8f0',
            backgroundImage: null,
            imageOffset: { x: 0, y: 0 },
            imageScale: 1,
            isTransparent: false,
        },
        edgeStyles: Array(4).fill({
            strokeColor: '#334155',
            strokeWidth: 4,
            isTransparent: false,
        })
    };

    setPages(prev => {
        const newPages = [...prev];
        const page = { ...newPages[currentPageIndex] }; // Shallow copy page
        page.shapes = [...page.shapes, newShape]; // Copy shapes array and append
        newPages[currentPageIndex] = page;
        return newPages;
    });
    
    // Auto-select the new shape
    setSelectedShapeId(newShape.id);
  };

  const handleMoveShape = (shapeId: string, delta: Point) => {
      // NOTE: History is recorded on MouseDown in PageView
      setPages(prev => {
          const newPages = [...prev];
          // Deep Copy Path to ensure history immutability
          const page = { ...newPages[currentPageIndex] };
          const shapes = [...page.shapes];
          const shapeIndex = shapes.findIndex(s => s.id === shapeId);
          
          if (shapeIndex === -1) return prev;
          
          const s = { ...shapes[shapeIndex] };
          const newVertices = s.vertices.map(v => add(v, delta));
          
          s.vertices = newVertices;
          shapes[shapeIndex] = s;
          page.shapes = shapes;
          newPages[currentPageIndex] = page;
          
          return newPages;
      });
  };

  const handleRenameShape = (shapeId: string, name: string) => {
      setPages(prev => {
          const newPages = [...prev];
          const page = { ...newPages[currentPageIndex] };
          const shapes = [...page.shapes];
          const idx = shapes.findIndex(s => s.id === shapeId);
          if (idx !== -1) {
              shapes[idx] = { ...shapes[idx], name };
              page.shapes = shapes;
              newPages[currentPageIndex] = page;
          }
          return newPages;
      });
  };

  const handleReorderShapes = (fromIndex: number, toIndex: number) => {
     setPages(prev => {
         const newPages = [...prev];
         const page = { ...newPages[currentPageIndex] };
         const shapes = [...page.shapes];
         
         const [moved] = shapes.splice(fromIndex, 1);
         shapes.splice(toIndex, 0, moved);
         
         page.shapes = shapes;
         newPages[currentPageIndex] = page;
         return newPages;
     });
  };

  const handleEditShape = (shapeId: string) => {
      setEditingShapeId(shapeId);
      setSelection({ type: 'shape', index: null });
      // Clear selection when entering edit mode to avoid confusion
      setSelectedShapeId(null);
  };

  const handleBackToPage = () => {
      // Select the shape we just finished editing
      if (editingShapeId) setSelectedShapeId(editingShapeId);
      setEditingShapeId(null);
  };

  const handleLoadProject = (newPages: Page[]) => {
      // Reset history when loading a new project
      setHistory([]);
      setFuture([]);
      // Ensure all loaded pages have necessary new fields if missing from JSON
      const sanitizedPages = newPages.map(p => ({
          ...p,
          imageOffset: p.imageOffset || { x: 0, y: 0 },
          imageScale: p.imageScale || 1
      }));
      setPages(sanitizedPages);
      setCurrentPageIndex(0);
      setEditingShapeId(null);
      setSelectedShapeId(null);
  };

  // --- Shape Modification Handlers ---
  
  const updateActiveShape = useCallback((updater: (shape: PolyShape) => PolyShape) => {
      if (!editingShapeId) return;
      
      setPages(prevPages => {
          const newPages = [...prevPages];
          const page = { ...newPages[currentPageIndex] };
          const shapes = [...page.shapes];
          const shapeIdx = shapes.findIndex(s => s.id === editingShapeId);
          
          if (shapeIdx === -1) return prevPages;

          shapes[shapeIdx] = updater({ ...shapes[shapeIdx] }); // Pass copy to updater
          page.shapes = shapes;
          newPages[currentPageIndex] = page;
          
          return newPages;
      });
  }, [editingShapeId, currentPageIndex]);


  const setShapeVertices = (newVertices: Point[]) => {
      updateActiveShape(shape => ({ ...shape, vertices: newVertices }));
  };

  const setGlobalStyle = (newStyle: ShapeStyle, syncEdges: boolean = false) => {
      updateActiveShape(shape => {
          let newEdgeStyles = shape.edgeStyles;
          if (syncEdges) {
              newEdgeStyles = shape.vertices.map(() => ({
                  strokeColor: newStyle.strokeColor,
                  strokeWidth: newStyle.strokeWidth,
                  isTransparent: newStyle.isTransparent,
              }));
          }
          return { ...shape, globalStyle: newStyle, edgeStyles: newEdgeStyles };
      });
  };

  const setEdgeStyle = (index: number, newStyle: EdgeStyle) => {
      updateActiveShape(shape => {
          const styles = [...shape.edgeStyles];
          styles[index] = newStyle;
          return { ...shape, edgeStyles: styles };
      });
  };

  const handleAddVertex = (newVertex: Point, edgeIndex: number) => {
      updateActiveShape(shape => {
          const newVertices = [...shape.vertices];
          newVertices.splice(edgeIndex + 1, 0, newVertex);
          
          const newEdgeStyles = [...shape.edgeStyles];
          newEdgeStyles.splice(edgeIndex + 1, 0, { ...shape.edgeStyles[edgeIndex] });
          
          setTimeout(() => setSelection({ type: 'vertex', index: edgeIndex + 1 }), 0);

          return { ...shape, vertices: newVertices, edgeStyles: newEdgeStyles };
      });
  };

  const handleDeleteVertex = () => {
      if (selection.type === 'vertex' && selection.index !== null) {
          updateActiveShape(shape => {
             if (shape.vertices.length <= 3) return shape;
             const idx = selection.index!;
             const newVertices = shape.vertices.filter((_, i) => i !== idx);
             const newEdgeStyles = [...shape.edgeStyles];
             newEdgeStyles.splice(idx, 1);
             setTimeout(() => setSelection({ type: 'shape', index: null }), 0);
             return { ...shape, vertices: newVertices, edgeStyles: newEdgeStyles };
          });
      }
  };

  return (
    <div className="flex h-screen w-screen flex-col md:flex-row overflow-hidden">
      <header className="md:hidden h-14 bg-white border-b border-slate-200 flex items-center px-4 shrink-0 z-20 shadow-sm">
         <div className="flex items-center gap-2 text-indigo-600 font-bold">
            <Scissors size={20} />
            <span>PolyClip</span>
         </div>
      </header>

      {/* Main Content Wrapper - Relative to position badge inside the workspace area */}
      <div className="relative flex-1 flex flex-col min-w-0 overflow-hidden">
        {editingShapeId && activeShape ? (
            <CanvasEditor
                globalStyle={activeShape.globalStyle}
                edgeStyles={activeShape.edgeStyles}
                vertices={activeShape.vertices}
                otherShapes={otherShapes}
                setVertices={setShapeVertices}
                selection={selection}
                setSelection={setSelection}
                onAddVertex={handleAddVertex}
                onGlobalStyleChange={setGlobalStyle}
                onBack={handleBackToPage}
                onInteractionStart={recordHistory}
                onSwitchShape={handleEditShape}
            />
        ) : (
            <PageView
                page={currentPage}
                pageIndex={currentPageIndex}
                totalPages={pages.length}
                selectedShapeId={selectedShapeId}
                onSelectShape={setSelectedShapeId}
                onPrevPage={handlePrevPage}
                onNextPage={handleNextPage}
                onAddPage={handleAddPage}
                onShapeCreate={handleCreateShape}
                onEditShape={handleEditShape}
                onMoveShape={handleMoveShape}
                onInteractionStart={recordHistory}
                onPageUpdate={handleUpdatePage}
            />
        )}

        {/* Badge: Positioned top-right of the editor window (not over sidebar) */}
        <div className="hidden md:flex absolute top-6 right-6 bg-white/95 backdrop-blur px-4 py-2 rounded-lg shadow-lg border border-slate-200 items-center gap-2 z-30 pointer-events-none">
            <div className="bg-indigo-600 text-white p-1.5 rounded-md shadow-sm">
                <Scissors size={18} />
            </div>
            <span className="font-bold text-slate-800">
                {editingShapeId ? "PolyClip Editor" : "PolyClip Composer"}
            </span>
        </div>
      </div>

      <Sidebar
        mode={editingShapeId ? 'editor' : 'page'}
        onInteractionStart={recordHistory}
        selectedShapeId={selectedShapeId}
        // Editor Props
        globalStyle={activeShape?.globalStyle}
        edgeStyles={activeShape?.edgeStyles}
        selection={selection}
        onGlobalStyleChange={setGlobalStyle}
        onEdgeStyleChange={setEdgeStyle}
        onDeleteVertex={handleDeleteVertex}
        vertexCount={activeShape?.vertices.length}
        // Page Props
        activePage={currentPage}
        pages={pages}
        onPageUpdate={handleUpdatePage}
        onEditShape={handleEditShape}
        onRenameShape={handleRenameShape}
        onReorderShapes={handleReorderShapes}
        onLoadProject={handleLoadProject}
      />
    </div>
  );
}
