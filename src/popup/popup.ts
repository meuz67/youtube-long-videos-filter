(() => {
  'use strict';

  interface Settings {
    enabled: boolean;
    minSeconds: number;
    blockSpeedup: boolean;
    blockTikTok: boolean;
  }

  const DEFAULTS: Settings = {
    enabled: true,
    minSeconds: 3600,
    blockSpeedup: true,
    blockTikTok: true
  };
  const enabled = document.querySelector<HTMLInputElement>('#enabled');
  const blockSpeedup = document.querySelector<HTMLInputElement>('#block-speedup');
  const blockTikTok = document.querySelector<HTMLInputElement>('#block-tiktok');
  const customHours = document.querySelector<HTMLInputElement>('#custom-hours');
  const valueLabel = document.querySelector<HTMLElement>('#value-label');
  const presetButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-hours]'));

  if (!enabled || !blockSpeedup || !blockTikTok || !customHours || !valueLabel) return;

  function render(settings: Settings): void {
    const hours = settings.minSeconds / 3600;
    enabled.checked = settings.enabled;
    blockSpeedup.checked = settings.blockSpeedup;
    blockTikTok.checked = settings.blockTikTok;
    customHours.value = Number.isInteger(hours)
      ? String(hours)
      : String(Number(hours.toFixed(2)));
    valueLabel.textContent = `${hours.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${hours === 1 ? 'hour' : 'hours'}`;
    presetButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.hours) === hours));
    });
  }

  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  function save(patch: Partial<Settings>): void {
    if (saveTimer !== undefined) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      void chrome.storage.local.set(patch as Record<string, unknown>);
    }, 100);
  }

  void chrome.storage.local.get(DEFAULTS).then(render).catch(() => render(DEFAULTS));
  enabled.addEventListener('change', () => save({ enabled: enabled.checked }));
  blockSpeedup.addEventListener('change', () => save({ blockSpeedup: blockSpeedup.checked }));
  blockTikTok.addEventListener('change', () => save({ blockTikTok: blockTikTok.checked }));

  presetButtons.forEach(button => button.addEventListener('click', () => {
    const hours = Number(button.dataset.hours);
    customHours.value = String(hours);
    valueLabel.textContent = `${hours} hours`;
    presetButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    save({ minSeconds: hours * 3600 });
  }));

  customHours.addEventListener('input', () => {
    const hours = Number(customHours.value);
    if (!Number.isFinite(hours) || hours <= 0) return;
    valueLabel.textContent = `${Number(hours.toFixed(2)).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${hours === 1 ? 'hour' : 'hours'}`;
    presetButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.hours) === hours));
    });
    save({ minSeconds: Math.round(hours * 3600) });
  });
})();
