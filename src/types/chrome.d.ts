interface ChromeStorageChange {
  oldValue?: unknown;
  newValue?: unknown;
}

interface ChromeStorageArea {
  get<T extends object>(defaults: T): Promise<T>;
  set(values: Record<string, unknown>): Promise<void>;
}

interface ChromeDynamicRule {
  id: number;
  priority: number;
  action: {
    type: 'redirect';
    redirect: { extensionPath: string };
  };
  condition: {
    urlFilter: string;
    resourceTypes: ['main_frame', 'sub_frame'];
  };
}

declare const chrome: {
  storage: {
    local: ChromeStorageArea;
    onChanged: {
      addListener(callback: (
        changes: Record<string, ChromeStorageChange>,
        areaName: string
      ) => void): void;
    };
  };
  declarativeNetRequest: {
    updateDynamicRules(options: {
      removeRuleIds: number[];
      addRules: ChromeDynamicRule[];
    }): Promise<void>;
  };
  runtime: {
    onInstalled: { addListener(callback: () => void): void };
    onStartup: { addListener(callback: () => void): void };
  };
};
