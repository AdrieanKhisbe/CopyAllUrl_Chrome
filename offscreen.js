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

        return new Promise((resolve, reject) => {
            // Use legacy method which works better in offscreen documents
            clipboardBuffer.val(str);
            clipboardBuffer.select();
            clipboardBuffer.focus();

            const oncopyBackup = document.oncopy;
            document.oncopy = function(e) {
                if (typeof extended_mime == "undefined" || extended_mime != true) {
                    return;
                }
                e.preventDefault();
                e.clipboardData.setData("text/html", str);
                e.clipboardData.setData("text/plain", str);
            };

            try {
                const successful = document.execCommand('copy');
                document.oncopy = oncopyBackup;
                if (successful) {
                    resolve();
                } else {
                    reject(new Error('execCommand copy failed'));
                }
            } catch (error) {
                document.oncopy = oncopyBackup;
                reject(error);
            }
        });
    },

    /**
     * Read content from clipboard
     * @returns {Promise<string>} - Clipboard content
     */
    read: function() {
        return new Promise((resolve, reject) => {
            // Use legacy method which works better in offscreen documents
            clipboardBuffer.val('');
            clipboardBuffer.focus();
            clipboardBuffer.select();

            try {
                const successful = document.execCommand('paste');
                if (successful) {
                    resolve(clipboardBuffer.val());
                } else {
                    reject(new Error('execCommand paste failed'));
                }
            } catch (error) {
                reject(error);
            }
        });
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