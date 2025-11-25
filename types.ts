
export interface Point {
  x: number;
  y: number;
}

export interface EdgeStyle {
  strokeColor: string;
  strokeWidth: number;
  isTransparent?: boolean;
}

export interface ShapeStyle {
  // Global defaults / bulk edit properties
  strokeColor: string;
  strokeWidth: number;
  fillColor: string; // Used if no image is present
  backgroundImage: HTMLImageElement | null;
  imageOffset: Point;
  imageScale: number;
  isTransparent?: boolean;
}

export type SelectionType = 'vertex' | 'edge' | 'shape';

export interface SelectionState {
  type: SelectionType;
  index: number | null; // null if type is shape
}

export interface EditorState {
  vertices: Point[];
  edgeStyles: EdgeStyle[];
  selection: SelectionState;
  hoveredEdgeIndex: number | null; 
}

// --- New Types for Multi-Page App ---

export interface PolyShape {
  id: string;
  name: string; // Added for Layers panel
  vertices: Point[];
  edgeStyles: EdgeStyle[];
  globalStyle: ShapeStyle;
}

export interface Page {
  id: string;
  backgroundImage: HTMLImageElement | null;
  imageOffset: Point;
  imageScale: number;
  shapes: PolyShape[];
}
