
import React, { useRef, useState } from 'react';
import { ShapeStyle, EdgeStyle, SelectionState, Page, PolyShape } from '../types';
import { Image as ImageIcon, Trash2, Upload, ZoomIn, Layers, PenTool, MousePointer2, FileText, GripVertical, Edit3, Save, FolderOpen, Download } from 'lucide-react';
import { saveImageToDB, saveProjectToJSON, loadProjectFromJSON } from '../utils/storage';

interface SidebarProps {
  mode: 'page' | 'editor';
  selectedShapeId?: string | null;
  // Editor Props
  globalStyle?: ShapeStyle;
  edgeStyles?: EdgeStyle[];
  selection?: SelectionState;
  onGlobalStyleChange?: (newStyle: ShapeStyle, syncEdges?: boolean) => void;
  onEdgeStyleChange?: (index: number, newStyle: EdgeStyle) => void;
  onDeleteVertex?: () => void;
  vertexCount?: number;
  onInteractionStart?: () => void;
  
  // Page Props
  activePage?: Page;
  pages?: Page[]; // Needed for save
  onPageUpdate?: (updates: Partial<Page>) => void;
  onEditShape?: (id: string) => void;
  onRenameShape?: (id: string, name: string) => void;
  onReorderShapes?: (fromIndex: number, toIndex: number) => void;
  onLoadProject?: (pages: Page[]) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  mode,
  selectedShapeId,
  globalStyle,
  edgeStyles,
  selection,
  onGlobalStyleChange,
  onEdgeStyleChange,
  onDeleteVertex,
  vertexCount,
  onInteractionStart,
  activePage,
  pages,
  onPageUpdate,
  onEditShape,
  onRenameShape,
  onReorderShapes,
  onLoadProject
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const projectLoadInputRef = useRef<HTMLInputElement>(null);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [dragOverShapeId, setDragOverShapeId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (onInteractionStart) onInteractionStart();
      
      try {
          // 1. Save to DB immediately for persistence
          const id = await saveImageToDB(file);
          
          // 2. Create optimized Object URL
          const url = URL.createObjectURL(file);
          const img = new Image();
          
          img.onload = () => {
              if (mode === 'editor' && onGlobalStyleChange && globalStyle) {
                  onGlobalStyleChange({ 
                      ...globalStyle, 
                      backgroundImage: img,
                      imageOffset: { x: 0, y: 0 }, 
                      imageScale: 1 
                  });
              } else if (mode === 'page' && onPageUpdate) {
                  onPageUpdate({
                      backgroundImage: img,
                      imageOffset: { x: 0, y: 0 },
                      imageScale: 1
                  });
              }
          };
          
          // Attach DB ID to element for later serialization
          img.src = url;
          img.dataset.dbId = id;
          
      } catch (error) {
          console.error("Failed to save image", error);
          alert("Failed to process image.");
      }
    }
    // Reset input
    if (e.target) e.target.value = '';
  };

  const removeImage = () => {
    if (onInteractionStart) onInteractionStart();
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (mode === 'editor' && onGlobalStyleChange && globalStyle) {
        onGlobalStyleChange({ ...globalStyle, backgroundImage: null });
    } else if (mode === 'page' && onPageUpdate) {
        onPageUpdate({ backgroundImage: null });
    }
  };
  
  const handleSaveProject = async () => {
      if (!pages) return;
      setIsLoading(true);
      try {
        await saveProjectToJSON(pages);
      } catch (e) {
        console.error(e);
        alert("Failed to save project.");
      } finally {
        setIsLoading(false);
      }
  };

  const handleLoadProject = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !onLoadProject) return;
      
      setIsLoading(true);
      try {
          const loadedPages = await loadProjectFromJSON(file);
          onLoadProject(loadedPages);
      } catch (e) {
          console.error(e);
          alert("Failed to load project file.");
      } finally {
          setIsLoading(false);
          if (e.target) e.target.value = '';
      }
  };

  // Drag and Drop Logic for Layers
  const handleDragStart = (e: React.DragEvent, index: number) => {
    e.dataTransfer.setData('index', index.toString());
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverShapeId(null);
    const sourceIndex = parseInt(e.dataTransfer.getData('index'));
    if (!isNaN(sourceIndex) && sourceIndex !== targetIndex && onReorderShapes) {
        onInteractionStart?.();
        onReorderShapes(sourceIndex, targetIndex);
    }
  };

  // --- PAGE MODE RENDER ---
  if (mode === 'page') {
      const reversedShapes = activePage?.shapes.map((s, i) => ({ shape: s, originalIndex: i })).reverse() || [];

      return (
        <div className="w-full md:w-80 bg-white border-l border-slate-200 p-6 flex flex-col gap-6 shadow-xl z-10 overflow-y-auto h-full relative">
            {isLoading && (
                <div className="absolute inset-0 bg-white/80 z-50 flex items-center justify-center">
                    <div className="text-indigo-600 font-bold animate-pulse">Processing...</div>
                </div>
            )}
            
            <div>
                <h2 className="text-xl font-bold text-slate-800 mb-1">Page {activePage?.id}</h2>
                <p className="text-sm text-slate-500">Configure page & layers</p>
            </div>
            
            <div className="space-y-3">
                <label className="text-xs font-medium text-slate-500 uppercase block">Page Background</label>
                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />

                {activePage?.backgroundImage ? (
                     <div className="space-y-4">
                        <div className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-50 aspect-[1/2] w-32 mx-auto shadow-sm">
                            <img 
                                src={activePage.backgroundImage.src} 
                                alt="bg" 
                                className="w-full h-full object-cover"
                                style={{
                                    objectPosition: `${50 + (activePage.imageOffset?.x || 0)/2}% ${50 + (activePage.imageOffset?.y || 0)/2}%`
                                }}
                            />
                            <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity gap-2">
                                <button onClick={removeImage} className="p-2 bg-white rounded-full hover:bg-red-50 text-red-600">
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        </div>
                        
                        <div className="bg-slate-50 rounded-lg p-3 border border-slate-100 space-y-2">
                            <div className="flex items-center justify-between">
                                <label className="text-xs font-medium text-slate-500 uppercase flex items-center gap-1">
                                    <ZoomIn size={12} /> Zoom
                                </label>
                                <span className="text-xs text-slate-600 font-mono">{(activePage.imageScale || 1).toFixed(1)}x</span>
                            </div>
                            <input
                                type="range"
                                min="0.1"
                                max="4"
                                step="0.1"
                                value={activePage.imageScale || 1}
                                onMouseDown={onInteractionStart}
                                onChange={(e) => onPageUpdate?.({ imageScale: parseFloat(e.target.value) })}
                                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                            />
                            <p className="text-[10px] text-slate-400 text-center pt-1">
                                Hold Alt + Drag on background to move
                            </p>
                        </div>

                        <button onClick={() => fileInputRef.current?.click()} className="w-full py-2 px-4 border border-slate-300 rounded text-sm text-slate-600 hover:bg-slate-50">
                            Change Image
                        </button>
                    </div>
                ) : (
                    <button onClick={() => fileInputRef.current?.click()} className="w-full border-2 border-dotted border-slate-300 rounded-lg p-4 flex flex-col items-center gap-2 text-slate-500 hover:bg-indigo-50">
                        <ImageIcon size={20} />
                        <span className="text-xs font-medium">Set Background</span>
                    </button>
                )}
            </div>
            
            <hr className="border-slate-100" />
            
            <div className="flex-1 overflow-hidden flex flex-col min-h-[200px]">
                 <h3 className="text-xs font-medium text-slate-500 uppercase mb-3 flex items-center gap-2">
                    <Layers size={14} /> Layers
                 </h3>
                 <div 
                    className="flex-1 overflow-y-auto pr-1 pb-4"
                    onDragEnd={() => setDragOverShapeId(null)}
                 >
                    {reversedShapes.length === 0 && (
                        <div className="text-sm text-slate-400 italic text-center py-4">
                            No shapes created.
                        </div>
                    )}
                    {reversedShapes.map(({ shape, originalIndex }) => {
                        const isDragTarget = dragOverShapeId === shape.id;
                        const isSelected = selectedShapeId === shape.id;
                        return (
                            <div 
                                key={shape.id} 
                                className="flex flex-col transition-all"
                                onDragOver={(e) => { e.preventDefault(); setDragOverShapeId(shape.id); }}
                                onDrop={(e) => handleDrop(e, originalIndex)}
                            >
                                {isDragTarget && (
                                    <div className="h-10 w-full border-2 border-dotted border-indigo-300 bg-indigo-50/50 rounded-lg mb-2 pointer-events-none transition-all" />
                                )}
                                <div 
                                    draggable
                                    onDragStart={(e) => handleDragStart(e, originalIndex)}
                                    className={`
                                        border rounded-lg p-2 mb-2 flex items-center gap-2 group transition-all cursor-default
                                        ${isSelected ? 'bg-indigo-50 border-indigo-200 ring-1 ring-indigo-200 shadow-sm' : 'bg-white border-slate-200 hover:border-indigo-300 hover:shadow-sm'}
                                    `}
                                >
                                    <div className={`cursor-grab active:cursor-grabbing ${isSelected ? 'text-indigo-400' : 'text-slate-400'}`}>
                                        <GripVertical size={16} />
                                    </div>
                                    
                                    <div className="flex-1 min-w-0">
                                        {editingNameId === shape.id ? (
                                            <input 
                                                autoFocus
                                                type="text"
                                                defaultValue={shape.name}
                                                onBlur={(e) => {
                                                    if (onRenameShape) {
                                                        onInteractionStart?.();
                                                        onRenameShape(shape.id, e.target.value);
                                                    }
                                                    setEditingNameId(null);
                                                }}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') e.currentTarget.blur();
                                                }}
                                                className="w-full text-sm px-1 py-0.5 border border-indigo-300 rounded outline-none"
                                            />
                                        ) : (
                                            <div 
                                                onClick={() => setEditingNameId(shape.id)}
                                                className={`text-sm font-medium truncate cursor-text ${isSelected ? 'text-indigo-900' : 'text-slate-700'}`}
                                                title="Click to rename"
                                            >
                                                {shape.name}
                                            </div>
                                        )}
                                    </div>
                                    
                                    {isSelected ? (
                                        <button
                                            onClick={() => onEditShape?.(shape.id)}
                                            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-2 py-1 rounded shadow-sm transition-colors flex items-center gap-1"
                                        >
                                            <Edit3 size={12} />
                                            Edit
                                        </button>
                                    ) : (
                                        <button 
                                            onClick={() => onEditShape?.(shape.id)}
                                            className="opacity-0 group-hover:opacity-100 p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-indigo-600"
                                            title="Edit Shape"
                                        >
                                            <Edit3 size={14} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                 </div>
            </div>
            
            <div className="pt-4 border-t border-slate-200 mt-auto space-y-2">
                <h3 className="text-xs font-medium text-slate-500 uppercase mb-2">Project</h3>
                <div className="grid grid-cols-2 gap-2">
                    <input ref={projectLoadInputRef} type="file" accept=".json" onChange={handleLoadProject} className="hidden" />
                    
                    <button 
                        onClick={handleSaveProject}
                        className="flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-900 text-white py-2 px-3 rounded-lg text-sm font-medium transition-colors"
                    >
                        <Save size={16} /> Save
                    </button>
                    
                    <button 
                        onClick={() => projectLoadInputRef.current?.click()}
                        className="flex items-center justify-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 py-2 px-3 rounded-lg text-sm font-medium transition-colors"
                    >
                        <FolderOpen size={16} /> Load
                    </button>
                </div>
            </div>
        </div>
      );
  }

  // --- EDITOR MODE RENDER ---
  if (!globalStyle || !edgeStyles || !selection) return null;

  const renderSelectionStatus = () => {
    let icon, text, subtext;
    switch (selection.type) {
        case 'vertex':
            icon = <MousePointer2 size={16} className="text-indigo-600" />;
            text = `Vertex ${selection.index}`;
            subtext = "Positioning point";
            break;
        case 'edge':
            icon = <PenTool size={16} className="text-indigo-600" />;
            text = `Edge ${selection.index}`;
            subtext = "Stroke properties";
            break;
        case 'shape':
        default:
            icon = <Layers size={16} className="text-indigo-600" />;
            text = "Shape Body";
            subtext = "Global properties & Fill";
            break;
    }

    return (
        <div className="bg-indigo-50 border border-indigo-100 rounded-lg p-3 flex items-center gap-3 mb-6">
            <div className="bg-white p-2 rounded-md shadow-sm border border-indigo-50">
                {icon}
            </div>
            <div>
                <div className="text-sm font-bold text-slate-800">{text}</div>
                <div className="text-xs text-indigo-600/80 font-medium">{subtext}</div>
            </div>
        </div>
    );
  };

  const isTransparent = selection.type === 'edge' && selection.index !== null
    ? !!edgeStyles[selection.index]?.isTransparent
    : !!globalStyle.isTransparent;

  return (
    <div className="w-full md:w-80 bg-white border-l border-slate-200 p-6 flex flex-col gap-6 shadow-xl z-10 overflow-y-auto h-full">
      <div>
        <h2 className="text-xl font-bold text-slate-800 mb-1">Editor</h2>
        <p className="text-sm text-slate-500">Configure your selection</p>
      </div>

      {renderSelectionStatus()}

      {(selection.type === 'edge' || selection.type === 'shape') && (
        <div className="space-y-4">
            <h3 className="font-semibold text-slate-700 flex items-center gap-2">
            {selection.type === 'edge' ? 'Edge Stroke' : 'Global Stroke'}
            </h3>
            
            <div className="grid grid-cols-1 gap-3">
                <div>
                    <label className="text-xs font-medium text-slate-500 uppercase mb-1 block">Width</label>
                    <input
                        type="range"
                        min="0"
                        max="40"
                        disabled={isTransparent}
                        value={selection.type === 'edge' && selection.index !== null ? edgeStyles[selection.index]?.strokeWidth : globalStyle.strokeWidth}
                        onMouseDown={onInteractionStart}
                        onChange={(e) => {
                            const val = parseInt(e.target.value);
                            if (selection.type === 'edge' && selection.index !== null && onEdgeStyleChange) {
                                onEdgeStyleChange(selection.index, { 
                                    ...edgeStyles[selection.index], 
                                    strokeWidth: val 
                                });
                            } else if (onGlobalStyleChange) {
                                onGlobalStyleChange({ ...globalStyle, strokeWidth: val }, true);
                            }
                        }}
                        className={`w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600 ${isTransparent ? 'opacity-50 grayscale' : ''}`}
                    />
                </div>
                
                <div>
                    <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-500 uppercase">Color</label>
                        <div className="flex items-center gap-2">
                            <input 
                                type="checkbox" 
                                id="transparent-check"
                                checked={isTransparent}
                                onChange={(e) => {
                                    if(onInteractionStart) onInteractionStart();
                                    const val = e.target.checked;
                                     if (selection.type === 'edge' && selection.index !== null && onEdgeStyleChange) {
                                        onEdgeStyleChange(selection.index, { 
                                            ...edgeStyles[selection.index], 
                                            isTransparent: val 
                                        });
                                    } else if (onGlobalStyleChange) {
                                        onGlobalStyleChange({ ...globalStyle, isTransparent: val }, true);
                                    }
                                }}
                                className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            />
                            <label htmlFor="transparent-check" className="text-xs text-slate-600 cursor-pointer select-none">Transparent</label>
                        </div>
                    </div>
                    
                    <div className={`flex items-center gap-2 ${isTransparent ? 'opacity-50 pointer-events-none' : ''}`}>
                        <input
                            type="color"
                            value={selection.type === 'edge' && selection.index !== null ? edgeStyles[selection.index]?.strokeColor : globalStyle.strokeColor}
                            onClick={onInteractionStart}
                            onChange={(e) => {
                                const val = e.target.value;
                                if (selection.type === 'edge' && selection.index !== null && onEdgeStyleChange) {
                                    onEdgeStyleChange(selection.index, { 
                                        ...edgeStyles[selection.index], 
                                        strokeColor: val 
                                    });
                                } else if (onGlobalStyleChange) {
                                    onGlobalStyleChange({ ...globalStyle, strokeColor: val }, true);
                                }
                            }}
                            className="w-10 h-10 p-1 rounded cursor-pointer bg-transparent border border-slate-200"
                        />
                    </div>
                </div>
            </div>
        </div>
      )}

      {selection.type === 'shape' && (
      <>
        <hr className="border-slate-100" />
        <div className="space-y-4">
            <h3 className="font-semibold text-slate-700 flex items-center gap-2">
            Fill & Background
            </h3>

            {!globalStyle.backgroundImage && (
                <div>
                    <label className="text-xs font-medium text-slate-500 uppercase mb-1 block">Solid Color</label>
                    <input
                        type="color"
                        value={globalStyle.fillColor}
                        onClick={onInteractionStart}
                        onChange={(e) =>
                            onGlobalStyleChange && onGlobalStyleChange({ ...globalStyle, fillColor: e.target.value })
                        }
                        className="w-10 h-10 p-1 rounded cursor-pointer bg-transparent border border-slate-200"
                    />
                </div>
            )}

            <div className="space-y-3">
            <label className="text-xs font-medium text-slate-500 uppercase block">Image Texture</label>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />

            {globalStyle.backgroundImage ? (
                <div className="space-y-4">
                    <div className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-50 aspect-video shadow-sm">
                        <img src={globalStyle.backgroundImage.src} alt="texture" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity gap-2">
                            <button onClick={() => fileInputRef.current?.click()} className="p-2 bg-white rounded-full hover:bg-slate-100 text-slate-800">
                                <Upload size={16} />
                            </button>
                            <button onClick={removeImage} className="p-2 bg-white rounded-full hover:bg-red-50 text-red-600">
                                <Trash2 size={16} />
                            </button>
                        </div>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-3 border border-slate-100 space-y-2">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-medium text-slate-500 uppercase flex items-center gap-1">
                                <ZoomIn size={12} /> Zoom
                            </label>
                            <span className="text-xs text-slate-600 font-mono">{(globalStyle.imageScale || 1).toFixed(1)}x</span>
                        </div>
                        <input
                            type="range"
                            min="0.1"
                            max="4"
                            step="0.1"
                            value={globalStyle.imageScale || 1}
                            onMouseDown={onInteractionStart}
                            onChange={(e) => onGlobalStyleChange && onGlobalStyleChange({ ...globalStyle, imageScale: parseFloat(e.target.value) })}
                            className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                        />
                    </div>
                </div>
            ) : (
                <button onClick={() => fileInputRef.current?.click()} className="w-full border-2 border-dotted border-slate-300 rounded-lg p-4 flex flex-col items-center gap-2 text-slate-500 hover:bg-indigo-50">
                    <ImageIcon size={24} />
                    <span className="text-sm font-medium">Upload Image</span>
                </button>
            )}
            </div>
        </div>
      </>
      )}

      <hr className="border-slate-100" />
      <div className="space-y-4">
        {selection.type === 'vertex' && vertexCount ? (
             <button
                onClick={() => { if(onInteractionStart) onInteractionStart(); onDeleteVertex?.(); }}
                disabled={vertexCount <= 3}
                className={`w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-medium transition-all ${
                vertexCount <= 3 ? 'bg-slate-100 text-slate-400' : 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-200'}`}
            >
                <Trash2 size={18} /> Delete Vertex
            </button>
        ) : (
             <div className="text-sm text-slate-400 text-center italic">Select a vertex to delete it.</div>
        )}
      </div>
    </div>
  );
};
