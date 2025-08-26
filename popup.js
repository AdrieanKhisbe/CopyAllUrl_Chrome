// Message handler for copy/paste feedback
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse){
    if (typeof request.type != 'string') return;
    switch(request.type){
        case "copy":
            var nombre = (request.copied_url > 1) ? 's' : '';
            jQuery('#message').removeClass('error').html("<b>"+request.copied_url+"</b> url"+nombre+" successfully copied !");
            setTimeout(function(){window.close();}, 3000);
            break;
        case "paste":
            // Show error message if present, otherwise close popup
            if (request.errorMsg) {
                jQuery('#message').addClass('error').html(request.errorMsg);
                return;
            }
            window.close();
            break;
    }
});

// Analytics helper functions
const AnalyticsHelper = {
    gaAccount: 'UA-30512078-5',
    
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
    
    trackEvent(category, action, label, value) {
        // Analytics tracking placeholder
        console.log('Analytics:', category, action, label, value);
    }
};

/**
 * Popup button handlers
 */
jQuery(function($){
    $('#actionCopy').on('click', async function(e, fromDefaultAction){
        const gaEvent = {
            action: 'Copy',
            label: (fromDefaultAction === true) ? 'BrowserAction' : 'Popup',
            actionMeta: await AnalyticsHelper.getActionMeta("copy")
        };
        
        // Get current window and send message to service worker
        const currentWindow = await chrome.windows.getCurrent();
        chrome.runtime.sendMessage({
            type: 'action-copy',
            window: currentWindow,
            gaEvent: gaEvent
        });
    });
    
    $('#actionPaste').on('click', async function(e, fromDefaultAction){
        const gaEvent = {
            action: 'Paste',
            label: (fromDefaultAction === true) ? 'BrowserAction' : 'Popup', 
            actionMeta: await AnalyticsHelper.getActionMeta("paste")
        };
        
        chrome.runtime.sendMessage({
            type: 'action-paste',
            gaEvent: gaEvent
        });
    });
    
    $('#actionOption').click(function(e){
        AnalyticsHelper.trackEvent('Internal link', 'Option', 'options.html');
        chrome.tabs.create({url: 'options.html'});
    });
    
    $('#contribute a').click(function(e){
        AnalyticsHelper.trackEvent('Internal link', 'Contribute', 'options.html#donate');
        chrome.tabs.create({url: 'options.html#donate'});
    });
    
    // Handle default action
    chrome.storage.local.get(['default_action']).then((result) => {
        const default_action = result.default_action || "menu";
        
        if (default_action !== "menu") {
            // Hide buttons
            $('body>ul').hide();
            $('#message').css({'padding':'3px 0 5px'});
            
            // Trigger default action
            switch(default_action){
                case "copy":
                    $('#actionCopy').trigger('click', [true]);
                    break;
                case "paste":
                    $('#actionPaste').trigger('click', [true]);
                    break;
            }
        }
    });
    
    // Show recent update notification
    chrome.runtime.sendMessage({type: 'check-recent-update'}, (response) => {
        if (response && response.recentUpdate) {
            const content = "New version recently installed. Check the <a href=\"http://finalclap.github.io/CopyAllUrl_Chrome/\">changelog</a>.";
            $('#recently-updated').html(content).show().find('a').click(function(e){
                AnalyticsHelper.trackEvent('External link', 'changelog recent update', $(this).attr('href'));
                chrome.tabs.create({url: $(this).attr('href')});
            });
        }
    });
});