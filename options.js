jQuery(document).ready(function($){
	// TODO: maybe rewrite without jQuery

	// Affichage version
	$('#cpau_version_label').html(chrome.runtime.getManifest().version);

	// Initialisation de l'état du formulaire
	OptionFormManager.init();

	// Save format changes
	$('#formats input[type=radio]').change(async function(e){
		await chrome.storage.local.set({"format": $(this).val()});
		OptionFormManager.init();
	});

	// HTML format changes
	$('#format_html_advanced input[type=radio]').change(async function(e){
		await chrome.storage.local.set({"anchor": $(this).val()});
		OptionFormManager.init();
	});

	// Custom format changes
	$('#format_custom_advanced>textarea').change(async function(e){
		await chrome.storage.local.set({"format_custom_advanced": $(this).val()});
		OptionFormManager.init();
	});

	// Intelligent paste
	$('#intelligent_paste').change(async function(e){
		await chrome.storage.local.set({"intelligent_paste": $(this).prop("checked").toString()});
		OptionFormManager.init();
	});

	// Copy tabs from all windows
	$('#walk_all_windows').change(async function(e){
		await chrome.storage.local.set({"walk_all_windows": $(this).prop("checked").toString()});
		OptionFormManager.init();
	});

	// Highlighted only
	$('#highlighted_tab_only').change(async function(e){
		await chrome.storage.local.set({"highlighted_tab_only": $(this).prop("checked").toString()});
		OptionFormManager.init();
	});

	// Default action
	$('#default_action').change(async function(e){
		await chrome.storage.local.set({"default_action": $(this).val()});
		OptionFormManager.init();
	});

	// MIME type
	$('#mime').change(async function(e){
		await chrome.storage.local.set({"mime": $(this).val()});
		OptionFormManager.init();
	});

	// Reset
	$('#reset_settings').click(function(e){
		OptionFormManager.optionsReset();
	});

	// Copyright
	var currentYear = new Date().getFullYear();
	if( $('#copyright-year-footer').text() < currentYear ){
		$('#copyright-year-footer').text(currentYear);
	}

	// Lien vers la page chrome://extensions/
	$('.open-link-via-chrome-api').click(function(e){
		e.preventDefault();
		e.stopImmediatePropagation();
		var href = $(this).attr('href');
		if (href == undefined) {
			return;
		}
		var gaAction = $(this).data('galinkid') || $(this).attr('id') || $(this).text() || 'Unset';
		if ($(this).hasClass('on-new-tab')) {
			chrome.tabs.create({url: href});
		} else {
			chrome.tabs.update({url: href});
		}
	});

	// Show recent update notification
	chrome.runtime.sendMessage({type: 'check-recent-update'}, (response) => {
		if (response && response.recentUpdate) {
			var content = "<h3>New version recently installed : " + chrome.runtime.getManifest().version + "</h3>"
				+ "Check the " + '<a href="http://finalclap.github.io/CopyAllUrl_Chrome/" data-galinkid="changelog recent update">' + "changelog</a> to see what's new !<br>"
				+ "<em>This notice will go off automatically</em>";
			$('#recently-updated').html(content).show();
		}
	});
});

/**
* Objet de gestion du formulaire d'options
*/
var OptionFormManager = {
	/**
	* Init form from chrome.storage.local (saved settings)
	*/
	init: async function(){
		const settings = await chrome.storage.local.get([
			'format', 'anchor', 'format_custom_advanced', 'intelligent_paste',
			'walk_all_windows', 'highlighted_tab_only', 'default_action', 'mime'
		]);

		const format = settings.format || 'text';
		const anchor = settings.anchor || 'url';
		const format_custom_advanced = settings.format_custom_advanced || '';
		const intelligent_paste = settings.intelligent_paste === 'true';
		const walk_all_windows = settings.walk_all_windows === 'true';
		const highlighted_tab_only = settings.highlighted_tab_only === 'true';
		const default_action = settings.default_action || 'menu';
		const mime = settings.mime || 'plaintext';

		// Coche Format
		this.cocherFormat(format);

		// Coche Anchor
		jQuery('#format_html_advanced input[type=radio]').attr('checked', false);
		jQuery('#format_html_anchor_' + anchor).attr('checked', true);

		// Restaure template custom
		jQuery('#format_custom_advanced>textarea').val(format_custom_advanced);

		// Panneaux avancés
		$('#format_html_advanced').hide();
		$('#format_custom_advanced').hide();
		if( format == 'html' ){
			$('#format_html_advanced').show();
		}
		if( format == 'custom' ){
			$('#format_custom_advanced').show();
		}

		// Coche Intelligent paste
		jQuery('#intelligent_paste').prop('checked', intelligent_paste);

		// Coche Copy tabs from all windows
		jQuery('#walk_all_windows').prop('checked', walk_all_windows);

		// Coche highlighted
		jQuery('#highlighted_tab_only').prop('checked', highlighted_tab_only);

		// Default action
		jQuery('#default_action').val(default_action);

		// MIME type
		jQuery('#mime').val(mime);
	},

	/**
	* Checks the Text or HTML checkbox
	*/
	cocherFormat: function(option){
		jQuery('#formats input[type=radio]').attr('checked', false);
		jQuery('#format_' + option).attr('checked', true);
	},

	/**
	* Reset all options
	*/
	optionsReset: async function(){
		await chrome.storage.local.remove([
			"format", "anchor", "format_custom_advanced", "intelligent_paste",
			"walk_all_windows", "highlighted_tab_only", "default_action", "mime"
		]);
		await this.init();
	}
};