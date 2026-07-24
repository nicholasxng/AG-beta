import { useState } from "react";
import type { Job } from "../types";

export interface UseDragDropResult {
  droppedJob: Job | null;
  setDroppedJob: React.Dispatch<React.SetStateAction<Job | null>>;
  handleDragStart: (e: React.DragEvent, job: any) => void;
  handleDrop: (e: React.DragEvent) => void;
  handleDragOver: (e: React.DragEvent) => void;
  resetDragDrop: () => void;
}

/**
 * Manages drag-and-drop state for job cards — pure event handlers with no
 * async or external dependencies.
 */
export function useDragDrop(): UseDragDropResult {
  const [droppedJob, setDroppedJob] = useState<Job | null>(null);

  const handleDragStart = (e: React.DragEvent, job: any) => {
    e.dataTransfer.setData("application/json", JSON.stringify(job));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const data = e.dataTransfer.getData("application/json");
    if (data) {
      const job = JSON.parse(data);
      setDroppedJob(job);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const resetDragDrop = () => {
    setDroppedJob(null);
  };

  return {
    droppedJob,
    setDroppedJob,
    handleDragStart,
    handleDrop,
    handleDragOver,
    resetDragDrop,
  };
}
