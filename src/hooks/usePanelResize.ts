import React, { useState, useRef, useEffect, useCallback } from 'react';

/**
 * AGY-61: usePanelResize
 *
 * Isolates the drag-to-resize state and event listener logic for the split-panel
 * layout out of AppShell (formerly JackAndJillLayout), preventing unnecessary re-renders
 * of unrelated subtrees when the panel is being dragged.
 *
 * @param initialWidth - Starting width of the resizable panel in pixels.
 * @param minWidth - Minimum allowed width in pixels (default 400).
 * @param maxWidth - Maximum allowed width in pixels (default 900).
 * @returns { panelWidth, handleDragStart } — bind handleDragStart to the drag handle's onMouseDown.
 */
export function usePanelResize(
  initialWidth: number,
  minWidth = 400,
  maxWidth = 900
) {
  const [panelWidth, setPanelWidth] = useState(initialWidth);
  const isDragging = useRef(false);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      const newWidth = document.body.clientWidth - e.clientX;
      if (newWidth >= minWidth && newWidth <= maxWidth) {
        setPanelWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      if (isDragging.current) {
        isDragging.current = false;
        document.body.style.cursor = 'default';
        document.body.style.userSelect = 'auto';
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [minWidth, maxWidth]);

  const handleDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isDragging.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  return { panelWidth, handleDragStart };
}
