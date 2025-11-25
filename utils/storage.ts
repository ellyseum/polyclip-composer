
import { Page, PolyShape, ShapeStyle } from '../types';

const DB_NAME = 'PolyClipDB';
const DB_VERSION = 1;
const STORE_IMAGES = 'images';

// --- IndexedDB Helpers ---

const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_IMAGES)) {
        db.createObjectStore(STORE_IMAGES, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const saveImageToDB = async (file: Blob): Promise<string> => {
  const db = await openDB();
  const buffer = await file.arrayBuffer();
  // Simple hash for ID to avoid duplicates
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const id = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_IMAGES, 'readwrite');
    const store = transaction.objectStore(STORE_IMAGES);
    
    // Check if exists first
    const checkReq = store.get(id);
    checkReq.onsuccess = () => {
        if (checkReq.result) {
            resolve(id); // Already exists
        } else {
             const request = store.put({ id, data: file });
             request.onsuccess = () => resolve(id);
             request.onerror = () => reject(request.error);
        }
    };
    checkReq.onerror = () => reject(checkReq.error);
  });
};

export const getImageFromDB = async (id: string): Promise<Blob | null> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_IMAGES, 'readonly');
    const store = transaction.objectStore(STORE_IMAGES);
    const request = store.get(id);
    request.onsuccess = () => resolve(request.result ? request.result.data : null);
    request.onerror = () => reject(request.error);
  });
};

// --- Serialization Helpers ---

// Convert Blob to Base64 for JSON export
const blobToBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

// Convert Base64 to Blob for JSON import
const base64ToBlob = async (base64: string): Promise<Blob> => {
  const res = await fetch(base64);
  return res.blob();
};

// Helper to process an image: Ensure it's in DB, return serializable object
const serializeImage = async (img: HTMLImageElement | null): Promise<{ type: 'image', id: string, data: string } | null> => {
  if (!img) return null;
  
  // If we have a DB ID attached (custom flow), use it to fetch fresh blob
  const dbId = img.dataset.dbId;
  let blob: Blob | null = null;
  
  if (dbId) {
    blob = await getImageFromDB(dbId);
  }
  
  // Fallback: if no DB ID (legacy), try to fetch from src (if it's a blob url or data url)
  if (!blob) {
      try {
        const res = await fetch(img.src);
        blob = await res.blob();
      } catch (e) {
          console.error("Could not fetch image source for serialization", e);
          return null;
      }
  }

  if (!blob) return null;
  
  // Ensure it's in DB (for the ID) and get Base64 (for the JSON)
  const id = await saveImageToDB(blob);
  const base64 = await blobToBase64(blob);
  
  return { type: 'image', id, data: base64 };
};

// Helper to reconstruct image from serializable object
const deserializeImage = async (obj: { type: 'image', id: string, data: string } | null): Promise<HTMLImageElement | null> => {
  if (!obj || obj.type !== 'image') return null;

  // 1. Convert Base64 to Blob
  const blob = await base64ToBlob(obj.data);
  
  // 2. Save to DB (persistence)
  const id = await saveImageToDB(blob);
  
  // 3. Create Object URL
  const url = URL.createObjectURL(blob);
  
  // 4. Create Image Element
  return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
          console.error("Failed to load image");
          resolve(null);
      }
      img.src = url;
      img.dataset.dbId = id;
  });
};


// --- Main Export/Import Functions ---

export const saveProjectToJSON = async (pages: Page[]) => {
  const serializedPages = await Promise.all(pages.map(async (page) => {
    return {
      ...page,
      backgroundImage: await serializeImage(page.backgroundImage),
      shapes: await Promise.all(page.shapes.map(async (shape) => ({
        ...shape,
        globalStyle: {
          ...shape.globalStyle,
          backgroundImage: await serializeImage(shape.globalStyle.backgroundImage)
        }
      })))
    };
  }));

  const projectData = {
    version: 1,
    timestamp: Date.now(),
    pages: serializedPages
  };

  const jsonString = JSON.stringify(projectData);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = `polyclip-project-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const loadProjectFromJSON = async (file: File): Promise<Page[]> => {
  const text = await file.text();
  const data = JSON.parse(text);
  
  if (!data.pages || !Array.isArray(data.pages)) {
      throw new Error("Invalid project file format");
  }

  const pages: Page[] = await Promise.all(data.pages.map(async (p: any) => ({
      ...p,
      backgroundImage: await deserializeImage(p.backgroundImage),
      shapes: await Promise.all(p.shapes.map(async (s: any) => ({
          ...s,
          globalStyle: {
              ...s.globalStyle,
              backgroundImage: await deserializeImage(s.globalStyle.backgroundImage)
          }
      })))
  })));

  return pages;
};
