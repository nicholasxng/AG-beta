export type ProgressState = {
  progress: number;
  status: string;
  estimatedTime: string | null;
  logs: string[];
  isProcessing: boolean;
  isExporting: boolean;
  isImporting: boolean;
  isFetchingJobs: boolean;
};

const defaultState: ProgressState = {
  progress: 0,
  status: '',
  estimatedTime: null,
  logs: [],
  isProcessing: false,
  isExporting: false,
  isImporting: false,
  isFetchingJobs: false,
};

type Listener = (state: ProgressState) => void;

class ProgressStore {
  private state: ProgressState = defaultState;
  private listeners: Set<Listener> = new Set();
  private interval: any = null;

  getState() {
    return this.state;
  }

  setState(partial: Partial<ProgressState> | ((state: ProgressState) => Partial<ProgressState>)) {
    const nextState = typeof partial === 'function' ? partial(this.state) : partial;
    this.state = { ...this.state, ...nextState };

    // Handle auto-progress interval logic
    this.checkInterval();

    this.notify();
  }

  private checkInterval() {
    if ((this.state.isProcessing || this.state.isExporting) && this.state.progress < 90) {
      if (!this.interval) {
        this.interval = setInterval(() => {
          this.setState((prev) => {
            if (prev.progress >= 90) return {};
            const increment = Math.max(0.1, (90 - prev.progress) / 30);

            let ext = prev.estimatedTime;
            if (ext) {
              const match = ext.match(/\d+/);
              if (match) {
                const secs = parseInt(match[0]);
                ext = secs <= 1 ? 'A few seconds...' : `~${secs - 1}s`;
              }
            }
            return {
              progress: prev.progress + increment,
              estimatedTime: ext || prev.estimatedTime,
            };
          });
        }, 1000);
      }
    } else {
      if (this.interval && !this.state.isProcessing && !this.state.isExporting) {
        clearInterval(this.interval);
        this.interval = null;
        if (this.state.progress !== 0 || this.state.estimatedTime !== null) {
          this.state.progress = 0;
          this.state.estimatedTime = null;
          this.notify();
        }
      }
    }
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}

export const progressStore = new ProgressStore();
