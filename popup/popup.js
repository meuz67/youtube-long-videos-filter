(() => {
  'use strict';
  const defaults = {
    enabled: true,
    minSeconds: 3600,
    blockSpeedup: true,
    blockTikTok: true,
    videoLanguage: 'any',
    showUnknownLanguage: false
  };
  const enabled = document.getElementById('enabled');
  const blockSpeedup = document.getElementById('block-speedup');
  const blockTikTok = document.getElementById('block-tiktok');
  const videoLanguage = document.getElementById('video-language');
  const languageCurrent = document.getElementById('language-current');
  const showUnknownLanguage = document.getElementById('show-unknown-language');
  const customHours = document.getElementById('custom-hours');
  const valueLabel = document.getElementById('value-label');
  const presetButtons = [...document.querySelectorAll('[data-hours]')];
  let saveTimer;

  function render(settings) {
    const hours = settings.minSeconds / 3600;
    enabled.checked = settings.enabled;
    blockSpeedup.checked = settings.blockSpeedup;
    blockTikTok.checked = settings.blockTikTok;
    videoLanguage.value = settings.videoLanguage;
    languageCurrent.textContent = videoLanguage.options[videoLanguage.selectedIndex]?.text || 'Any language';
    showUnknownLanguage.checked = settings.showUnknownLanguage;
    customHours.value = Number.isInteger(hours) ? String(hours) : String(Number(hours.toFixed(2)));
    valueLabel.textContent = `${hours.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${hours === 1 ? 'hour' : 'hours'}`;
    presetButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.hours) === hours));
    });
  }

  function save(patch) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => chrome.storage.local.set(patch), 100);
  }

  chrome.storage.local.get(defaults, render);
  enabled.addEventListener('change', () => save({ enabled: enabled.checked }));
  blockSpeedup.addEventListener('change', () => save({ blockSpeedup: blockSpeedup.checked }));
  blockTikTok.addEventListener('change', () => save({ blockTikTok: blockTikTok.checked }));
  videoLanguage.addEventListener('change', () => {
    languageCurrent.textContent = videoLanguage.options[videoLanguage.selectedIndex]?.text || 'Any language';
    save({ videoLanguage: videoLanguage.value });
  });
  showUnknownLanguage.addEventListener('change', () => save({ showUnknownLanguage: showUnknownLanguage.checked }));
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
    const normalized = Math.round(hours * 3600);
    valueLabel.textContent = `${Number(hours.toFixed(2)).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${hours === 1 ? 'hour' : 'hours'}`;
    presetButtons.forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.hours) === hours)));
    save({ minSeconds: normalized });
  });
})();
