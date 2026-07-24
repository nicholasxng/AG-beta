/**
 * @vitest-environment jsdom
 */
import React from "react";
import { render, screen, act, waitFor } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach } from "vitest";
import { useJobFeed } from "./useJobFeed";
import * as apiClient from "../lib/apiClient";

vi.mock("../lib/apiClient");
vi.mock("../lib/auth", () => ({ db: {}, auth: null }));
vi.mock("../lib/firestoreErrors", () => ({
  handleFirestoreError: vi.fn(), // suppress throw so localStorage fallback is reached
  OperationType: { LIST: "list", WRITE: "write" },
}));
vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn().mockResolvedValue({ docs: [] }),
  setDoc: vi.fn().mockResolvedValue({}),
  doc: vi.fn(),
  serverTimestamp: vi.fn(),
}));


import type { User } from "firebase/auth";
const mockUser = { uid: "test-user" } as unknown as User;

const DEFAULT_PARAMS = {
  user: mockUser,
  token: "test-token",
  sheetId: "sheet-1",
  docId: "doc-1",
  saveSettings: vi.fn(),
  setError: vi.fn(),
};

// Simple test harness
function TestHarness({ params = DEFAULT_PARAMS }: { params?: typeof DEFAULT_PARAMS }) {
  const { jobs, allUnseenJobs, refreshJobs, loadMoreJobs, getJobId } = useJobFeed(params);

  return (
    <div>
      <div data-testid="jobs-count">{jobs.length}</div>
      <div data-testid="unseen-count">{allUnseenJobs.length}</div>
      <div data-testid="first-job-id">{jobs[0] ? getJobId(jobs[0]) : ""}</div>
      <button onClick={refreshJobs} data-testid="btn-refresh">Refresh</button>
      <button onClick={loadMoreJobs} data-testid="btn-load-more">Load More</button>
    </div>
  );
}

describe("useJobFeed", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("fetches jobs and populates state", async () => {
    vi.mocked(apiClient.fetchJobsApi).mockResolvedValueOnce({
      jobs: [
        { company: "Acme", title: "Engineer" },
        { company: "Beta", title: "Manager" },
      ],
    });

    render(<TestHarness />);

    await act(async () => {
      screen.getByTestId("btn-refresh").click();
    });

    await waitFor(() => {
      expect(screen.getByTestId("jobs-count").textContent).toBe("2");
      expect(screen.getByTestId("unseen-count").textContent).toBe("2");
    });

    expect(apiClient.fetchJobsApi).toHaveBeenCalledWith("sheet-1", "test-token");
  });

  it("shows nothing and does not call API when sheetId is empty", async () => {
    render(
      <TestHarness
        params={{ ...DEFAULT_PARAMS, sheetId: "" }}
      />
    );

    await act(async () => {
      screen.getByTestId("btn-refresh").click();
    });

    expect(apiClient.fetchJobsApi).not.toHaveBeenCalled();
    expect(screen.getByTestId("jobs-count").textContent).toBe("0");
  });

  it("filters out seen jobs from Firestore", async () => {
    const { getDocs } = await import("firebase/firestore");
    vi.mocked(getDocs).mockResolvedValueOnce({
      docs: [{ data: () => ({ jobId: "acme-engineer" }) }],
    } as any);

    vi.mocked(apiClient.fetchJobsApi).mockResolvedValueOnce({
      jobs: [
        { company: "Acme", title: "Engineer" },
        { company: "Beta", title: "Manager" },
      ],
    });

    render(<TestHarness />);

    await act(async () => {
      screen.getByTestId("btn-refresh").click();
    });

    await waitFor(() => {
      // Acme-Engineer is filtered; only Beta-Manager remains
      expect(screen.getByTestId("jobs-count").textContent).toBe("1");
    });
  });

  it("falls back to localStorage when Firestore times out", async () => {
    const { getDocs } = await import("firebase/firestore");
    vi.mocked(getDocs).mockImplementationOnce(
      () => new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 10))
    );

    // global.localStorage is a vi.fn() mock (see vitest.setup.ts); configure getItem
    vi.mocked(global.localStorage.getItem).mockImplementation((key) => {
      if (key === `recruiter_seen_jobs_${mockUser.uid}`) {
        return JSON.stringify(["acme-engineer"]);
      }
      return null;
    });

    vi.mocked(apiClient.fetchJobsApi).mockResolvedValueOnce({
      jobs: [
        { company: "Acme", title: "Engineer" },
        { company: "Beta", title: "Manager" },
      ],
    });

    render(<TestHarness />);

    await act(async () => {
      screen.getByTestId("btn-refresh").click();
    });

    await waitFor(() => {
      expect(screen.getByTestId("jobs-count").textContent).toBe("1");
    });
  });

  it("loadMoreJobs paginates correctly", async () => {
    const manyJobs = Array.from({ length: 12 }, (_, i) => ({
      company: `Co${i}`,
      title: `Role${i}`,
    }));
    vi.mocked(apiClient.fetchJobsApi).mockResolvedValueOnce({ jobs: manyJobs });

    render(<TestHarness />);

    await act(async () => {
      screen.getByTestId("btn-refresh").click();
    });

    await waitFor(() => {
      expect(screen.getByTestId("jobs-count").textContent).toBe("5");
    });

    await act(async () => {
      screen.getByTestId("btn-load-more").click();
    });

    expect(screen.getByTestId("jobs-count").textContent).toBe("10");
  });

  it("getJobId normalises company and title to slug", async () => {
    vi.mocked(apiClient.fetchJobsApi).mockResolvedValueOnce({
      jobs: [{ company: "Acme Corp!", title: "Sr. Engineer" }],
    });

    render(<TestHarness />);

    await act(async () => {
      screen.getByTestId("btn-refresh").click();
    });

    await waitFor(() => {
      expect(screen.getByTestId("first-job-id").textContent).toBe(
        "acme-corp--sr--engineer"
      );
    });
  });
});
