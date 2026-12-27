interface ChromeStorageChange {
  oldValue?: unknown;
  newValue?: unknown;
}

interface ChromeStorageArea {
  get<T extends object>(defaults: T): Promise<T>;
  set(values: Record<string, unknown>): Promise<void>;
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
};
