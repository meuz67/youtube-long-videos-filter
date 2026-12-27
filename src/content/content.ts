(() => {
  'use strict';

  interface Settings {
    enabled: boolean;
    minSeconds: number;
    blockSpeedup: boolean;
    videoLanguage: 'en' | 'uk' | 'any';
    showUnknownLanguage: boolean;
  }

  const CARD_SELECTOR = [
    'ytd-rich-item-renderer',
    'ytd-video-renderer',
    'ytd-compact-video-renderer',
    'ytd-grid-video-renderer',
    'yt-lockup-view-model'
  ].join(',');
  const DURATION_SELECTOR = [
    'ytd-thumbnail-overlay-time-status-renderer #text',
    'ytd-thumbnail-overlay-time-status-renderer',
    '.yt-badge-shape__text',
    '[aria-label*="second"]',
    '[aria-label*="minute"]',
    '[aria-label*="hour"]'
  ].join(',');
  const DEFAULT_SETTINGS: Settings = {
    enabled: true,
    minSeconds: 3600,
    blockSpeedup: true,
    videoLanguage: 'any',
    showUnknownLanguage: false
  };

  let settings: Settings = { ...DEFAULT_SETTINGS };
  let settingsRevision = 0;
  const tracked = new Set<HTMLElement>();
  const fingerprints = new WeakMap<HTMLElement, string>();
  let scheduled = false;

  function parseDuration(text: string | null | undefined): number | null {
    if (!text) return null;
    const value = text.trim();
    const clock = value.match(/(?:^|\s)(\d{1,3}:\d{1,2}(?::\d{1,2})?)(?:\s|$)/);
    if (clock) {
      const parts = clock[1].split(':').map(Number);
      if (parts.some(Number.isNaN) || parts.slice(1).some(part => part > 59)) return null;
      return parts.length === 2
        ? parts[0] * 60 + parts[1]
        : parts[0] * 3600 + parts[1] * 60 + parts[2];
    }

    // YouTube can expose accessible duration labels instead of a clock string.
    const normalized = value.toLowerCase();
    let total = 0;
    let found = false;
    for (const match of normalized.matchAll(/(\d+)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/g)) {
      const amount = Number(match[1]);
      const unit = match[2];
      total += amount * (/^(hour|hr|h)/.test(unit) ? 3600 : /^(minute|min|m)/.test(unit) ? 60 : 1);
      found = true;
    }
    return found ? total : null;
  }

  function getDuration(card: HTMLElement): number | null {
    const badge = card.querySelector<HTMLElement>(DURATION_SELECTOR);
    if (!badge) return null;
    for (const text of [badge.textContent, badge.getAttribute('aria-label'), badge.title]) {
      const duration = parseDuration(text);
      if (duration !== null) return duration;
    }
    return null;
  }

  function isAdvertisement(card: HTMLElement): boolean {
    return card.matches('[is-ad], .ytd-promoted-sparkles-web-renderer') ||
      Boolean(card.querySelector('ytd-ad-slot-renderer, .ytd-promoted-sparkles-web-renderer, [aria-label="Ad"]'));
  }

  function containsVideo(card: HTMLElement): boolean {
    return Boolean(card.querySelector('a[href*="/watch?v="]'));
  }

  function getVideoId(card: HTMLElement): string {
    const link = card.querySelector<HTMLAnchorElement>('a[href*="/watch?v="]');
    if (!link) return '';
    try {
      return new URL(link.href, location.origin).searchParams.get('v') ?? '';
    } catch {
      return '';
    }
  }

  function getLanguage(card: HTMLElement): YTVideoLanguage.Code {
    const titleElement = card.querySelector<HTMLElement>(
      '#video-title, a#video-title, h3 a, .yt-lockup-metadata-view-model__title'
    );
    const descriptionElement = card.querySelector<HTMLElement>(
      '#description-text, .metadata-snippet-text, [data-video-description]'
    );
    const captionLanguages = Array.from(card.querySelectorAll<HTMLElement>(
      'track[srclang], [data-caption-language], [itemprop="inLanguage"]'
    )).map(element =>
      element.getAttribute('srclang') ??
      element.getAttribute('data-caption-language') ??
      element.getAttribute('content') ??
      element.textContent?.trim() ?? ''
    ).filter(Boolean);

    const title = titleElement?.textContent?.trim() || titleElement?.getAttribute('title') || '';
    const description = descriptionElement?.textContent?.trim() ?? '';
    return YTVideoLanguage.detectForVideo(getVideoId(card), { title, description, captionLanguages }).language;
  }

  function updateCard(card: HTMLElement): void {
    if (!card.isConnected || isAdvertisement(card) || !containsVideo(card)) {
      card.classList.remove('ylvf-hidden-video');
      tracked.delete(card);
      fingerprints.delete(card);
      return;
    }

    const duration = getDuration(card);
    const language = settings.videoLanguage === 'any' ? 'unknown' : getLanguage(card);
    const fingerprint = `${settingsRevision}:${duration}:${language}`;
    const shouldHide = YTVideoLanguage.shouldHide(duration, language, settings);
    if (fingerprints.get(card) === fingerprint) {
      if (card.classList.contains('ylvf-hidden-video') !== shouldHide) {
        card.classList.toggle('ylvf-hidden-video', shouldHide);
      }
      return;
    }
    fingerprints.set(card, fingerprint);
    tracked.add(card);
    card.classList.toggle('ylvf-hidden-video', shouldHide);
  }

  function processRoot(root: Node): void {
    if (!(root instanceof Element)) return;
    if (root instanceof HTMLVideoElement) enforceSpeedLimit(root);
    root.querySelectorAll<HTMLVideoElement>('video').forEach(enforceSpeedLimit);
    if (root.matches(CARD_SELECTOR)) updateCard(root as HTMLElement);
    root.querySelectorAll<HTMLElement>(CARD_SELECTOR).forEach(updateCard);
  }

  const SHORTS_LINK_SELECTOR = 'a[href^="/shorts"]';
  const SHORTS_ENTRY_SELECTOR = 'ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer, yt-tab-shape';

  function hideShortsNavigation(root: Node): void {
    if (!(root instanceof Element)) return;
    const links: Element[] = [];
    if (root.matches(SHORTS_LINK_SELECTOR)) links.push(root);
    links.push(...root.querySelectorAll(SHORTS_LINK_SELECTOR));
    links.forEach(link => {
      const entry = link.closest<HTMLElement>(SHORTS_ENTRY_SELECTOR) ?? link;
      entry.classList.add('ylvf-hidden-shorts-entry');
    });
  }

  function flush(): void {
    scheduled = false;
    document.querySelectorAll<HTMLElement>(CARD_SELECTOR).forEach(updateCard);
  }

  function scheduleFullPass(): void {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(flush);
  }

  function applySettings(next: Partial<Settings>): void {
    const minSeconds = Number(next.minSeconds);
    settings = {
      enabled: typeof next.enabled === 'boolean' ? next.enabled : DEFAULT_SETTINGS.enabled,
      minSeconds: Number.isFinite(minSeconds) && minSeconds >= 0
        ? minSeconds
        : DEFAULT_SETTINGS.minSeconds,
      blockSpeedup: typeof next.blockSpeedup === 'boolean'
        ? next.blockSpeedup
        : DEFAULT_SETTINGS.blockSpeedup,
      videoLanguage: next.videoLanguage === 'en' || next.videoLanguage === 'uk' || next.videoLanguage === 'any'
        ? next.videoLanguage
        : DEFAULT_SETTINGS.videoLanguage,
      showUnknownLanguage: typeof next.showUnknownLanguage === 'boolean'
        ? next.showUnknownLanguage
        : DEFAULT_SETTINGS.showUnknownLanguage
    };
    settingsRevision += 1;
    tracked.forEach(card => {
      if (!card.isConnected) tracked.delete(card);
      else updateCard(card);
    });
    document.querySelectorAll<HTMLVideoElement>('video').forEach(enforceSpeedLimit);
    scheduleFullPass();
  }

  function enforceSpeedLimit(video: HTMLVideoElement): void {
    if (settings.blockSpeedup && video.playbackRate > 1) video.playbackRate = 1;
  }

  document.addEventListener('ratechange', event => {
    if (event.target instanceof HTMLVideoElement) enforceSpeedLimit(event.target);
  }, true);

  void chrome.storage.local.get(DEFAULT_SETTINGS).then(applySettings).catch(() => {
    applySettings(DEFAULT_SETTINGS);
  });
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || (
      !changes.enabled && !changes.minSeconds && !changes.blockSpeedup &&
      !changes.videoLanguage && !changes.showUnknownLanguage
    )) return;
    void chrome.storage.local.get(DEFAULT_SETTINGS).then(applySettings);
  });

  const observer = new MutationObserver(records => {
    for (const record of records) {
      record.addedNodes.forEach(node => {
        processRoot(node);
        hideShortsNavigation(node);
      });
      if (record.target instanceof Element) {
        if (record.type === 'attributes' && record.attributeName === 'href') {
          hideShortsNavigation(record.target);
        }
        const card = record.target.closest<HTMLElement>(CARD_SELECTOR);
        if (card) updateCard(card);
      } else if (record.target.parentElement) {
        const card = record.target.parentElement.closest<HTMLElement>(CARD_SELECTOR);
        if (card) updateCard(card);
      }
    }
  });

  function start(): void {
    if (!document.body) return;
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [
        'aria-label', 'title', 'is-ad', 'class', 'href',
        'srclang', 'data-caption-language', 'content'
      ]
    });
    hideShortsNavigation(document.body);
    scheduleFullPass();
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
  document.addEventListener('yt-navigate-finish', scheduleFullPass);
  window.addEventListener('popstate', scheduleFullPass);
})();
