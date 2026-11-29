import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function parseYouTubeVideoId(url: string): string | null {
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/);
  return match ? match[1] : null;
}

// In-memory cache for seamless local video transfer between /create and /room/[roomId]
let inMemoryLocalFile: { file: File; roomId?: string } | null = null;

export function setPendingLocalFile(file: File, roomId?: string) {
  inMemoryLocalFile = { file, roomId };
  if (typeof window !== 'undefined') {
    (window as any).__vt_local_file = inMemoryLocalFile;
  }
}

export function getPendingLocalFile(roomId?: string): File | null {
  if (typeof window !== 'undefined' && (window as any).__vt_local_file) {
    const item = (window as any).__vt_local_file;
    if (!roomId || !item.roomId || item.roomId === roomId) {
      return item.file;
    }
  }
  if (inMemoryLocalFile) {
    if (!roomId || !inMemoryLocalFile.roomId || inMemoryLocalFile.roomId === roomId) {
      return inMemoryLocalFile.file;
    }
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
