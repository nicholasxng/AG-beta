/**
 * @vitest-environment jsdom
 */
import React from "react";
import { render, screen, act, waitFor } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach } from "vitest";
import { useBackgroundDoc } from "./useBackgroundDoc";
import * as apiClient from "../lib/apiClient";

vi.mock("../lib/apiClient");

const DEFAULT_PARAMS = {
  token: "test-token",
  docId: "doc-1",
  sheetId: "sheet-1",
  saveSettings: vi.fn(),
  setError: vi.fn(),
};

function TestHarness({ params = DEFAULT_PARAMS }: { params?: typeof DEFAULT_PARAMS }) {
  const { background, fetchBackgroundFromDoc } = useBackgroundDoc(params);
  return (
    <div>
      <div data-testid="background">{background}</div>
      <button onClick={fetchBackgroundFromDoc} data-testid="btn-fetch">Fetch</button>
    </div>
  );
}

describe("useBackgroundDoc", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches and sets background on success", async () => {
    vi.mocked(apiClient.readGoogleDocApi).mockResolvedValueOnce({
      text: "My professional background text.",
    });

    render(<TestHarness />);

    await act(async () => {
      screen.getByTestId("btn-fetch").click();
    });

    await waitFor(() => {
      expect(screen.getByTestId("background").textContent).toBe(
        "My professional background text."
      );
    });
    expect(apiClient.readGoogleDocApi).toHaveBeenCalledWith("doc-1", "test-token");
    expect(DEFAULT_PARAMS.saveSettings).toHaveBeenCalledWith("sheet-1", "doc-1");
  });

  it("calls setError and does not fetch when docId is empty", async () => {
    render(
      <TestHarness params={{ ...DEFAULT_PARAMS, docId: "" }} />
    );

    await act(async () => {
      screen.getByTestId("btn-fetch").click();
    });

    expect(apiClient.readGoogleDocApi).not.toHaveBeenCalled();
    expect(DEFAULT_PARAMS.setError).toHaveBeenCalledWith("Please provide a Google Doc ID.");
  });

  it("calls setError when API throws", async () => {
    vi.mocked(apiClient.readGoogleDocApi).mockRejectedValueOnce(
      new Error("Network failure")
    );

    render(<TestHarness />);

    await act(async () => {
      screen.getByTestId("btn-fetch").click();
    });

    await waitFor(() => {
      expect(DEFAULT_PARAMS.setError).toHaveBeenCalledWith("Network failure");
    });
    // background should remain empty
    expect(screen.getByTestId("background").textContent).toBe("");
  });
});
