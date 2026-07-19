/// <reference types="chrome" />

// Open side panel when extension icon is clicked
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

// Message listener for communication between content scripts and side panel
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'JOB_SCRAPED':
      // Store scraped data and forward to side panel
      console.log('[Service Worker] Job scraped:', message.data);
      chrome.storage.local.set({ lastScrapedJob: message.data });
      // Broadcast to all extension contexts (including side panel)
      chrome.runtime.sendMessage({ type: 'JOB_SCRAPED', data: message.data }).catch(() => {
        // Side panel might not be open, that's ok
      });
      break;

    case 'REQUEST_SCRAPE':
      // Side panel requests a scrape of current tab
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]?.id) {
          chrome.scripting.executeScript({
            target: { tabId: tabs[0].id },
            files: ['content-scraper.js'],
          }).catch((err) => {
            console.error('Failed to inject scraper:', err);
          });
        }
      });
      break;

    case 'SCAN_FORM_FIELDS':
      // Side panel requests form field scan on current tab
      // Inject into ALL frames (main + iframes) to find forms in embedded ATS widgets
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        if (tabs[0]?.id) {
          const tabId = tabs[0].id;
          try {
            await chrome.scripting.executeScript({
              target: { tabId, allFrames: true },
              files: ['content-autofill.js'],
            });
            // Ask all frames to scan — only frames with fields will respond
            let responded = false;
            const timeout = setTimeout(() => {
              if (!responded) {
                responded = true;
                sendResponse({ fields: [] });
              }
            }, 8000);
            setTimeout(() => {
              chrome.tabs.sendMessage(tabId, { type: 'SCAN_FORM' }, (response) => {
                if (!responded) {
                  responded = true;
                  clearTimeout(timeout);
                  sendResponse(response || { fields: [] });
                }
              });
            }, 100);
          } catch (err) {
            console.error('Failed to inject autofill:', err);
            sendResponse({ fields: [] });
          }
        } else {
          sendResponse({ fields: [] });
        }
      });
      return true; // async response

    case 'FILL_FORM_VALUES':
      // Side panel sends pre-computed values to fill
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        if (tabs[0]?.id) {
          const tabId = tabs[0].id;
          try {
            await chrome.scripting.executeScript({
              target: { tabId, allFrames: true },
              files: ['content-autofill.js'],
            });
            setTimeout(() => {
              chrome.tabs.sendMessage(tabId, {
                type: 'FILL_FORM',
                values: message.values,
              }, (response) => {
                sendResponse(response || { filled: [], failed: [] });
              });
            }, 100);
          } catch (err) {
            console.error('Failed to fill form:', err);
            sendResponse({ filled: [], failed: [] });
          }
        } else {
          sendResponse({ filled: [], failed: [] });
        }
      });
      return true; // async response

    case 'REQUEST_AUTOFILL':
      // Legacy — keep for backward compat
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        if (tabs[0]?.id) {
          const tabId = tabs[0].id;
          try {
            await chrome.scripting.executeScript({
              target: { tabId },
              files: ['content-autofill.js'],
            });
            setTimeout(() => {
              chrome.tabs.sendMessage(tabId, {
                type: 'AUTOFILL_DATA',
                data: message.profileData,
              });
            }, 100);
          } catch (err) {
            console.error('Failed to inject autofill:', err);
          }
        }
      });
      break;

    case 'AUTOFILL_COMPLETE':
      chrome.storage.local.set({ lastAutofillResult: message.data });
      break;

    case 'GET_CURRENT_TAB':
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        sendResponse({ tab: tabs[0] || null });
      });
      return true; // async response

    case 'CAPTURE_SCREENSHOT':
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]?.id) {
          chrome.tabs.captureVisibleTab(tabs[0].windowId, { format: 'png' }, (dataUrl) => {
            sendResponse({ dataUrl });
          });
        } else {
          sendResponse({ dataUrl: null });
        }
      });
      return true; // async response
  }
});

// Tab update listener for auto-scrape
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    chrome.storage.local.get('autoScrapeEnabled', (result) => {
      if (result.autoScrapeEnabled && isJobPage(tab.url!)) {
        chrome.scripting.executeScript({
          target: { tabId },
          files: ['content-scraper.js'],
        }).catch(() => {
          // Silently fail if page blocks script injection
        });
      }
    });
  }
});

function isJobPage(url: string): boolean {
  const patterns = [
    /linkedin\.com\/jobs\//,
    /greenhouse\.io/,
    /lever\.co/,
    /workday\.com.*\/job/,
    /indeed\.com\/(viewjob|jobs)/,
    /glassdoor\.com\/job/,
    /careers\./,
    /\/jobs?\//,
    /\/career/,
    /docs\.google\.com\/forms\//,
    /ashbyhq\.com/,
    /jobs\.ashby\.com/,
    /smartrecruiters\.com/,
    /bamboohr\.com\/jobs/,
    /icims\.com/,
    /apply\.workable\.com/,
    /rippling\.com\/.*\/jobs/,
  ];
  return patterns.some((p) => p.test(url));
}
