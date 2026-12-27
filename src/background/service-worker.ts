(() => {
  'use strict';

  const RULE_ID = 7342101;
  const DEFAULT_BLOCK_TIKTOK = true;
  const TIKTOK_REDIRECT_RULE: ChromeDynamicRule = {
    id: RULE_ID,
    priority: 1,
    action: {
      type: 'redirect',
      redirect: { extensionPath: '/blocked.html' }
    },
    condition: {
      urlFilter: '||tiktok.com^',
      resourceTypes: ['main_frame', 'sub_frame']
    }
  };

  let syncQueue: Promise<void> = Promise.resolve();

  function syncTikTokRule(): void {
    syncQueue = syncQueue.then(async () => {
      const settings = await chrome.storage.local.get({ blockTikTok: DEFAULT_BLOCK_TIKTOK });
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: [RULE_ID],
        addRules: settings.blockTikTok ? [TIKTOK_REDIRECT_RULE] : []
      });
    }).catch(error => {
      console.error('Unable to update the TikTok blocking rule.', error);
    });
  }

  chrome.runtime.onInstalled.addListener(syncTikTokRule);
  chrome.runtime.onStartup.addListener(syncTikTokRule);
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.blockTikTok) syncTikTokRule();
  });

  syncTikTokRule();
})();
