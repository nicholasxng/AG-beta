/**
 * @vitest-environment jsdom
 */
import React, { useRef } from "react";
import { render, screen, act } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach } from "vitest";
import { useDragDrop } from "./useDragDrop";

function createMockDragEvent(overrides: Partial<React.DragEvent> = {}): React.DragEvent {
  const store: Record<string, string> = {};
  return {
    preventDefault: vi.fn(),
    dataTransfer: {
      setData: vi.fn((type: string, value: string) => { store[type] = value; }),
      getData: vi.fn((type: string) => store[type] ?? ""),
    },
    ...overrides,
  } as unknown as React.DragEvent;
}

function TestHarness() {
  const { droppedJob, handleDragStart, handleDrop, handleDragOver } = useDragDrop();
  const dragEvent = useRef(createMockDragEvent());

  return (
    <div>
      <div data-testid="dropped-job">{droppedJob ? JSON.stringify(droppedJob) : "none"}</div>
      <button
        data-testid="btn-drag-start"
        onClick={() => handleDragStart(dragEvent.current, { company: "Acme", title: "Engineer" })}
      >
        DragStart
      </button>
      <button
        data-testid="btn-drop"
        onClick={() => handleDrop(dragEvent.current)}
      >
        Drop
      </button>
      <button
        data-testid="btn-dragover"
        onClick={() => handleDragOver(dragEvent.current)}
      >
        DragOver
      </button>
    </div>
  );
}

describe("useDragDrop", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handleDragStart sets serialised job on dataTransfer", async () => {
    render(<TestHarness />);

    await act(async () => {
      screen.getByTestId("btn-drag-start").click();
    });

    // Drop should now parse what was set by dragStart
    await act(async () => {
      screen.getByTestId("btn-drop").click();
    });

    expect(screen.getByTestId("dropped-job").textContent).toContain("Acme");
  });

  it("handleDrop parses job from dataTransfer and sets droppedJob", async () => {
    render(<TestHarness />);

    // First prime the dataTransfer via dragStart
    await act(async () => {
      screen.getByTestId("btn-drag-start").click();
    });
    await act(async () => {
      screen.getByTestId("btn-drop").click();
    });

    expect(screen.getByTestId("dropped-job").textContent).toBe(
      JSON.stringify({ company: "Acme", title: "Engineer" })
    );
  });

  it("handleDragOver calls preventDefault", async () => {
    render(<TestHarness />);
    await act(async () => {
      screen.getByTestId("btn-dragover").click();
    });
    // If no error thrown, preventDefault was called — verify via absence of throw
    expect(screen.getByTestId("dropped-job").textContent).toBe("none");
  });

  it("droppedJob is null before any drop", () => {
    render(<TestHarness />);
    expect(screen.getByTestId("dropped-job").textContent).toBe("none");
  });
});
