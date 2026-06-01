export interface LogMessage {
  timestamp: string;
  message: string;
}

class LogsStore {
  private logs: LogMessage[] = [];
  private maxLogs = 500;

  addLog(message: string) {
    const log: LogMessage = {
      timestamp: new Date().toISOString(),
      message,
    };
    
    this.logs.push(log);
    
    // Cap log size
    if (this.logs.length > this.maxLogs) {
      this.logs.shift();
    }
    
    console.log(`[SYNC-STUDIO] ${message}`);
  }

  getLogs(): LogMessage[] {
    return this.logs;
  }

  clearLogs() {
    this.logs = [];
  }
}

// Global singleton instance
const globalRef = global as any;
if (!globalRef.logsStore) {
  globalRef.logsStore = new LogsStore();
}

export const logsStore = globalRef.logsStore as LogsStore;
