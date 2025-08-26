/**
 * Offscreen document for clipboard operations
 * Handles clipboard read/write operations that require DOM access
 */

let clipboardBuffer;

jQuery(function($){
    // Initialize clipboard buffer
    clipboardBuffer = $('#clipboardBuffer');
});

/**
 * Clipboard operations object
 */
const Clipboard = {
    /**
     * Write string to clipboard
     * @param {string} str - String to copy to clipboard
     * @param {boolean} extended_mime - Whether to use HTML MIME type
     */
    write: function(str, extended_mime) {
        if (str == '' || str == undefined) {
            str = '<empty>';
        }
        
        // Try modern clipboard API first
        if (navigator.clipboard && navigator.clipboard.writeText) {
            if (extended_mime && navigator.clipboard.write) {
                // For HTML content
                const clipboardItem = new ClipboardItem({
                    'text/html': new Blob([str], { type: 'text/html' }),
                    'text/plain': new Blob([str], { type: 'text/plain' })
                });
                return navigator.clipboard.write([clipboardItem]);
            } else {
                // For plain text
                return navigator.clipboard.writeText(str);
            }
        } else {
            // Fallback to legacy method
            clipboardBuffer.val(str);
            clipboardBuffer.select();
            
            const oncopyBackup = document.oncopy;
            document.oncopy = function(e) {
                if (typeof extended_mime == "undefined" || extended_mime != true) {
                    return;
                }
                e.preventDefault();
                e.clipboardData.setData("text/html", str);
                e.clipboardData.setData("text/plain", str);
            };
            document.execCommand('copy');
            document.oncopy = oncopyBackup;
        }
    },
    
    /**
     * Read content from clipboard
     * @returns {Promise<string>} - Clipboard content
     */
    read: function() {
        if (navigator.clipboard && navigator.clipboard.readText) {
            return navigator.clipboard.readText();
        } else {
            // Fallback to legacy method
            return new Promise((resolve) => {
                clipboardBuffer.val('');
                clipboardBuffer.select();
                document.execCommand('paste');
                resolve(clipboardBuffer.val());
            });
        }
    }
};

/**
 * Message handler for clipboard operations
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.target !== 'offscreen') {
        return;
    }
    
    switch (message.type) {
        case 'clipboard-write':
            Clipboard.write(message.data, message.extended_mime)
                .then(() => {
                    sendResponse({ success: true });
                })
                .catch((error) => {
                    sendResponse({ success: false, error: error.message });
                });
            return true; // Keep message channel open for async response
            
        case 'clipboard-read':
            Clipboard.read()
                .then((data) => {
                    sendResponse({ success: true, data: data });
                })
                .catch((error) => {
                    sendResponse({ success: false, error: error.message });
                });
            return true; // Keep message channel open for async response
            
        default:
            sendResponse({ success: false, error: 'Unknown message type' });
    }
});