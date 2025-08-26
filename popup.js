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


/**
 * Popup button handlers
 */
jQuery(function($){
    $('#actionCopy').on('click', async function(e, fromDefaultAction){
        // Get current window and send message to service worker
        const currentWindow = await chrome.windows.getCurrent();
        chrome.runtime.sendMessage({
            type: 'action-copy',
            window: currentWindow
        });
    });

    $('#actionPaste').on('click', async function(e, fromDefaultAction){

        chrome.runtime.sendMessage({
            type: 'action-paste'
        });
    });

    $('#actionOption').click(function(e){
        chrome.tabs.create({url: 'options.html'});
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
                chrome.tabs.create({url: $(this).attr('href')});
            });
        }
    });
});