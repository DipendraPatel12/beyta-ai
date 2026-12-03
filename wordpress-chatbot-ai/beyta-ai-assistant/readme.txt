=== Beyta AI Assistant ===
Contributors: beyta
Tags: chatbot, real estate, ai, property
Requires at least: 6.5
Tested up to: 6.8
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later

AI property assistant for Beyta: guided property discovery, ranked matches and smart side-by-side comparisons.

== Description ==

Adds a floating "Beyta AI" chat button to every page. Visitors answer a few questions
(buy/rent, location, budget, type, bedrooms, amenities), get ranked property matches with a
match percentage and explanation, and can compare 2–3 properties in a full report
(recommendation, key differences, ownership costs, maps, all details).

* Works in a Shadow DOM — theme and Elementor styles cannot break it.
* Fully responsive: popup on desktop, full-screen on phones, full-page view for comparisons.
* Demo mode with sample data, or Live mode connected to the Beyta AI API (Express).

== Installation ==

1. Plugins → Add New → Upload Plugin → choose beyta-ai-assistant.zip → Install → Activate.
2. Settings → Beyta AI. It starts in Demo mode, so you can check the design right away.
3. For Live mode: add the shared secret to wp-config.php
   `define( 'BEYTA_AI_SHARED_SECRET', 'long-random-secret' );`
   matching `BEYTA_AI_SHARED_SECRET` in `beyta-backend/.env`, enter the Backend URL (e.g. `http://127.0.0.1:4100`), switch Mode to Live, and click Test Backend Connection.

== Frequently Asked Questions ==

= How do I add a button that opens the assistant? =
Use the shortcode `[beyta_ai_button text="Ask Beyta AI"]`, or `view="full"` for the full-page view.
From JavaScript: `window.BeytaAI.open()`.

= How do I change the colors? =
Settings → Beyta AI → Appearance, or in Appearance → Customize → Additional CSS:
`beyta-ai-assistant { --beyta-primary: #E4572E; }`

= Does it load third-party services? =
Exo 2 from Google Fonts (if the theme doesn't load it) and Google Maps embeds in comparisons.
Both can be turned off in the settings.

== Developer hooks ==

* `beyta_ai_config` — filter the config passed to the widget.
* `beyta_ai_enabled` — return false to hide the widget on a request.
* `beyta_ai_allowed_hosts` — extra hosts allowed to call the WordPress REST proxy (e.g. staging).
* `beyta_ai_listing_post_type` — override the property post type slug for listing index sync (default `property`).

== Changelog ==

= 1.0.0 =
* First release: discovery chat, ranked results, compare tray, full view, comparison report, settings page, JWT endpoint.
