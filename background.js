/**
 * Service Worker Background Script for Manifest V3
 * Migrated from background.js - removed DOM dependencies and jQuery
 */

/**
 * Clipboard operations via offscreen document
 */
const Clipboard = {
    /**
     * Ensure offscreen document exists
     */
    async ensureOffscreenDocument() {
        if (await chrome.offscreen.hasDocument?.()) return;
        
        await chrome.offscreen.createDocument({
            url: chrome.runtime.getURL('offscreen.html'),
            reasons: ['CLIPBOARD'],
            justification: 'Write formatted URLs to clipboard'
        });
    },

    /**
     * Write string to clipboard via offscreen document
     * @param {string} str - String to copy to clipboard
     * @param {boolean} extended_mime - Whether to use HTML MIME type
     */
    async write(str, extended_mime) {
        await this.ensureOffscreenDocument();
        
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage({
                target: 'offscreen',
                type: 'clipboard-write',
                data: str,
                extended_mime: extended_mime
            }, (response) => {
                if (response?.success) {
                    resolve();
                } else {
                    reject(new Error(response?.error || 'Clipboard write failed'));
                }
            });
        });
    },

    /**
     * Read content from clipboard via offscreen document
     * @returns {Promise<string>} - Clipboard content
     */
    async read() {
        await this.ensureOffscreenDocument();
        
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage({
                target: 'offscreen',
                type: 'clipboard-read'
            }, (response) => {
                if (response?.success) {
                    resolve(response.data);
                } else {
                    reject(new Error(response?.error || 'Clipboard read failed'));
                }
            });
        });
    }
};

/**
 * Action handlers
 */
const Action = {
    /**
     * Copy URLs from tabs to clipboard
     * @param {Object} opt - Options object
     */
    async copy(opt) {
        // Get tab query parameters
        const tabQuery = { windowId: opt.window.id };
        
        // Check if "Copy tabs from all windows" is enabled
        try {
            const result = await chrome.storage.local.get(['walk_all_windows']);
            if (result.walk_all_windows === 'true') {
                delete tabQuery.windowId;
            }
        } catch(ex) {}
        
        const tabs = await chrome.tabs.query(tabQuery);
        
        // Get configuration from storage
        const config = await chrome.storage.local.get([
            'format', 'highlighted_tab_only', 'mime'
        ]);
        
        const format = config.format || 'text';
        const highlighted_tab_only = config.highlighted_tab_only === 'true';
        const extended_mime = config.mime === 'html';
        
        // Filter tabs if needed
        let filteredTabs = tabs;
        if (highlighted_tab_only) {
            filteredTabs = tabs.filter(tab => tab.highlighted);
        }
        
        // Generate output text
        let outputText = '';
        switch (format) {
            case 'html':
                outputText = CopyTo.html(filteredTabs);
                break;
            case 'custom':
                outputText = await CopyTo.custom(filteredTabs);
                break;
            case 'json':
                outputText = CopyTo.json(filteredTabs);
                break;
            default:
                outputText = CopyTo.text(filteredTabs);
        }
        
        // Copy to clipboard
        await Clipboard.write(outputText, extended_mime && format === 'html');
        
        // Send message to popup
        chrome.runtime.sendMessage({
            type: "copy",
            copied_url: filteredTabs.length
        });
        
        // Track event
        AnalyticsHelper.trackEvent('Action', opt.gaEvent.action, opt.gaEvent.label, filteredTabs.length);
    },

    /**
     * Paste URLs from clipboard to open new tabs
     * @param {Object} opt - Options object
     */
    async paste(opt) {
        try {
            const clipboardString = await Clipboard.read();
            
            // Extract URLs - intelligent paste or line by line
            const config = await chrome.storage.local.get(['intelligent_paste']);
            let urlList;
            
            if (config.intelligent_paste === 'true') {
                urlList = clipboardString.match(/(https?|ftp|ssh|mailto):\/\/[a-z0-9\/:%_+.,#?!@&=-]+/gi);
            } else {
                urlList = clipboardString.split('\n');
            }
            
            if (!urlList) {
                chrome.runtime.sendMessage({
                    type: "paste",
                    errorMsg: "No URL found in the clipboard"
                });
                return;
            }
            
            // Extract URLs from HTML format if present
            urlList = urlList.map(url => {
                const matches = url.match(/<a[^>]+href="([^"]+)"/i);
                return matches ? matches[1] : url.trim();
            }).filter(url => url && url !== '');
            
            // Open all URLs in new tabs
            for (const url of urlList) {
                await chrome.tabs.create({ url: url });
            }
            
            // Send success message to popup
            chrome.runtime.sendMessage({ type: "paste" });
            
            // Track event
            AnalyticsHelper.trackEvent('Action', opt.gaEvent.action, opt.gaEvent.label, urlList.length);
            
        } catch (error) {
            chrome.runtime.sendMessage({
                type: "paste",
                errorMsg: error.message
            });
        }
    }
};

/**
 * Copy formatting functions
 */
const CopyTo = {
    // Copy URLs as HTML
    html: function(tabs) {
        return new Promise(async (resolve) => {
            const config = await chrome.storage.local.get(['anchor']);
            const anchor = config.anchor || 'url';
            
            let s = '';
            for (const tab of tabs) {
                let rowAnchor = tab.url;
                if (anchor === 'title') {
                    // Note: Encoder is not available in service worker
                    // Using simple HTML encoding
                    rowAnchor = tab.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                }
                s += `<a href="${tab.url}">${rowAnchor}</a><br/>\n`;
            }
            resolve(s);
        });
    },

    // Copy URLs with custom template
    custom: async function(tabs) {
        const config = await chrome.storage.local.get(['format_custom_advanced']);
        const template = config.format_custom_advanced;
        
        if (!template) {
            return 'ERROR : Row template is empty ! (see options page)';
        }
        
        let s = '';
        for (const tab of tabs) {
            let currentRow = template;
            currentRow = currentRow.replace(/\$url/gi, tab.url);
            currentRow = currentRow.replace(/\$title/gi, tab.title);
            s += currentRow;
        }
        return s;
    },

    // Copy URLs as plain text
    text: function(tabs) {
        return tabs.map(tab => tab.url).join('\n') + '\n';
    },

    // Copy URLs as JSON
    json: function(tabs) {
        const data = tabs.map(tab => ({ url: tab.url, title: tab.title }));
        return JSON.stringify(data);
    }
};

/**
 * Keyboard shortcuts handler
 */
chrome.commands.onCommand.addListener(async (command) => {
    const window = await chrome.windows.getCurrent();
    
    switch (command) {
        case "copy":
            const copyEvent = {
                action: 'Copy',
                label: 'Command',
                actionMeta: await AnalyticsHelper.getActionMeta("copy")
            };
            await Action.copy({ window: window, gaEvent: copyEvent });
            break;
            
        case "paste":
            const pasteEvent = {
                action: 'Paste',
                label: 'Command',
                actionMeta: await AnalyticsHelper.getActionMeta("paste")
            };
            await Action.paste({ gaEvent: pasteEvent });
            break;
    }
});

/**
 * Update notification manager
 */
const UpdateManager = {
    runtimeOnInstalledStatus: null,

    async recentUpdate() {
        try {
            const result = await chrome.storage.local.get(['update_last_time']);
            if (!result.update_last_time) return false;
            
            const timeDiff = new Date().getTime() - new Date(parseInt(result.update_last_time)).getTime();
            return timeDiff < 1000 * 3600 * 24;
        } catch (ex) {
            return false;
        }
    },

    async setBadge() {
        const isRecent = await this.recentUpdate();
        await chrome.action.setBadgeText({
            text: isRecent ? 'NEW' : ''
        });
    }
};

/**
 * Runtime installation handler
 */
chrome.runtime.onInstalled.addListener(async (details) => {
    if (details.reason !== 'update') {
        UpdateManager.runtimeOnInstalledStatus = `Not an update (${details.reason})`;
        return;
    }

    const manifest = chrome.runtime.getManifest();
    if (details.previousVersion === manifest.version) {
        UpdateManager.runtimeOnInstalledStatus = `Same version (${details.previousVersion})`;
        return;
    }

    // Store update information
    await chrome.storage.local.set({
        'update_last_time': new Date().getTime(),
        'update_previous_version': details.previousVersion
    });
    
    UpdateManager.runtimeOnInstalledStatus = "Updated";
    await UpdateManager.setBadge();

    // Track update event
    AnalyticsHelper.trackEvent('Lifecycle', 'Update', details.previousVersion);

    // Show notification
    chrome.notifications.create("cpau_update_notification", {
        type: "basic",
        title: "Copy All Urls updated",
        message: `New version installed : ${manifest.version}. Click to see new features.`,
        iconUrl: "img/umbrella_128.png"
    });
});

/**
 * Notification click handler
 */
chrome.notifications.onClicked.addListener((notificationId) => {
    if (notificationId === "cpau_update_notification") {
        AnalyticsHelper.trackEvent('Internal link', 'Notification', 'http://finalclap.github.io/CopyAllUrl_Chrome/');
        chrome.tabs.create({ url: 'http://finalclap.github.io/CopyAllUrl_Chrome/' });
    }
});

/**
 * Analytics helper (simplified for service worker)
 */
const AnalyticsHelper = {
    gaAccount: 'UA-30512078-5',

    async getShortSettings() {
        const settings = await chrome.storage.local.get([
            'format', 'anchor', 'default_action', 'mime', 
            'highlighted_tab_only', 'intelligent_paste', 'walk_all_windows'
        ]);
        
        return {
            fm: settings.format || 'text',
            an: settings.anchor || 'url',
            da: settings.default_action || 'menu',
            mm: settings.mime || 'plaintext',
            hl: settings.highlighted_tab_only === 'true' ? 1 : 0,
            ip: settings.intelligent_paste === 'true' ? 1 : 0,
            ww: settings.walk_all_windows === 'true' ? 1 : 0
        };
    },

    async getActionMeta(action) {
        const settings = await chrome.storage.local.get([
            'format', 'anchor', 'mime', 'highlighted_tab_only', 
            'walk_all_windows', 'intelligent_paste'
        ]);
        
        switch (action) {
            case "copy":
                return {
                    fm: settings.format || 'text',
                    an: settings.anchor || 'url',
                    mm: settings.mime || 'plaintext',
                    hl: settings.highlighted_tab_only === 'true' ? 1 : 0,
                    ww: settings.walk_all_windows === 'true' ? 1 : 0
                };
            case "paste":
                return {
                    ip: settings.intelligent_paste === 'true' ? 1 : 0
                };
        }
    },

    // Simplified tracking for service worker
    trackEvent(category, action, label, value) {
        // Note: GA tracking would need to be updated for service worker context
        // This is a placeholder for the tracking logic
        console.log('Analytics:', category, action, label, value);
    }
};

/**
 * Message handler for popup/options communication
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // Skip messages targeted for offscreen document
    if (message.target === 'offscreen') {
        return;
    }
    
    switch (message.type) {
        case 'action-copy':
            Action.copy(message).catch(console.error);
            break;
            
        case 'action-paste':
            Action.paste(message).catch(console.error);
            break;
            
        case 'check-recent-update':
            UpdateManager.recentUpdate().then(recentUpdate => {
                sendResponse({ recentUpdate });
            });
            return true; // Keep message channel open for async response
            
        default:
            console.log('Unknown message type:', message.type);
    }
});

// Initialize badge on startup
UpdateManager.setBadge();

// Migrate localStorage to chrome.storage.local on first run
chrome.runtime.onStartup.addListener(async () => {
    // Migration logic if needed - move localStorage to chrome.storage.local
    await migrateFromLocalStorage();
});

/**
 * Migrate settings from localStorage to chrome.storage.local
 */
async function migrateFromLocalStorage() {
    // This would run once to migrate existing user settings
    // Implementation depends on whether there are existing users
}