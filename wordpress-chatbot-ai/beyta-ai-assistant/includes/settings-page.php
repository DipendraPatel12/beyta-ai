<?php
/**
 * wp-admin → Settings → Beyta AI
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'admin_menu',
	function () {
		add_options_page(
			__( 'Beyta AI Assistant', 'beyta-ai-assistant' ),
			__( 'Beyta AI', 'beyta-ai-assistant' ),
			'manage_options',
			'beyta-ai-assistant',
			'beyta_ai_render_settings_page'
		);
	}
);

add_action(
	'admin_init',
	function () {
		register_setting(
			'beyta_ai',
			BEYTA_AI_OPTION,
			array(
				'type'              => 'array',
				'sanitize_callback' => 'beyta_ai_sanitize_settings',
				'default'           => beyta_ai_defaults(),
			)
		);
	}
);

add_action(
	'admin_enqueue_scripts',
	function ( $hook ) {
		if ( 'settings_page_beyta-ai-assistant' !== $hook ) {
			return;
		}
		wp_enqueue_style( 'wp-color-picker' );
		wp_enqueue_script( 'wp-color-picker' );
		wp_add_inline_script( 'wp-color-picker', 'jQuery(function($){ $(".beyta-ai-color").wpColorPicker(); });' );
	}
);

function beyta_ai_field_name( $key ) {
	return esc_attr( BEYTA_AI_OPTION . '[' . $key . ']' );
}

function beyta_ai_render_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$s          = beyta_ai_settings();
	$saved_key  = '' !== $s['shared_secret'] ? $s['shared_secret'] : $s['jwt_secret'];
	$has_secret = beyta_ai_secret_from_constant() || '' !== $saved_key;
	$health_url = rest_url( 'beyta-ai/v1/health' );
	$rest_nonce = wp_create_nonce( 'wp_rest' );
	?>
	<div class="wrap">
		<h1><?php esc_html_e( 'Beyta AI Assistant', 'beyta-ai-assistant' ); ?></h1>
		<p><?php esc_html_e( 'Chat widget for property discovery and comparison. Changes apply to the live site immediately after saving.', 'beyta-ai-assistant' ); ?></p>

		<form method="post" action="options.php">
			<?php settings_fields( 'beyta_ai' ); ?>

			<h2 class="title"><?php esc_html_e( 'General', 'beyta-ai-assistant' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Show the assistant', 'beyta-ai-assistant' ); ?></th>
					<td>
						<label><input type="checkbox" name="<?php echo beyta_ai_field_name( 'enabled' ); ?>" value="1" <?php checked( $s['enabled'], 1 ); ?>>
						<?php esc_html_e( 'Show the floating chat button on the website', 'beyta-ai-assistant' ); ?></label>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="beyta-ai-hide-on"><?php esc_html_e( 'Hide on pages', 'beyta-ai-assistant' ); ?></label></th>
					<td>
						<input id="beyta-ai-hide-on" type="text" class="regular-text" name="<?php echo beyta_ai_field_name( 'hide_on' ); ?>" value="<?php echo esc_attr( $s['hide_on'] ); ?>" placeholder="12, 345">
						<p class="description"><?php esc_html_e( 'Comma-separated page or post IDs where the widget should not appear (e.g. checkout).', 'beyta-ai-assistant' ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Shortcode', 'beyta-ai-assistant' ); ?></th>
					<td>
						<code>[beyta_ai_button text="Ask Beyta AI"]</code> &nbsp; <code>[beyta_ai_button text="Compare with AI" view="full"]</code>
						<p class="description"><?php esc_html_e( 'Adds a button that opens the assistant. Works in pages, posts and the Elementor Shortcode widget.', 'beyta-ai-assistant' ); ?></p>
					</td>
				</tr>
			</table>

			<h2 class="title"><?php esc_html_e( 'Backend connection', 'beyta-ai-assistant' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Mode', 'beyta-ai-assistant' ); ?></th>
					<td>
						<fieldset>
							<label><input type="radio" name="<?php echo beyta_ai_field_name( 'mode' ); ?>" value="mock" <?php checked( $s['mode'], 'mock' ); ?>>
							<?php esc_html_e( 'Demo — sample data in the browser (no backend needed)', 'beyta-ai-assistant' ); ?></label><br>
							<label><input type="radio" name="<?php echo beyta_ai_field_name( 'mode' ); ?>" value="live" <?php checked( $s['mode'], 'live' ); ?>>
							<?php esc_html_e( 'Live — connect to the Beyta AI API (Express) via WordPress proxy', 'beyta-ai-assistant' ); ?></label>
						</fieldset>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="beyta-ai-api"><?php esc_html_e( 'Backend URL', 'beyta-ai-assistant' ); ?></label></th>
					<td>
						<?php if ( beyta_ai_backend_url_from_constant() ) : ?>
							<p><span class="dashicons dashicons-yes-alt" style="color:#00a32a"></span> <code><?php echo esc_html( beyta_ai_backend_url() ); ?></code> <?php esc_html_e( '(set in wp-config.php via BEYTA_AI_BACKEND_URL)', 'beyta-ai-assistant' ); ?></p>
						<?php else : ?>
							<input id="beyta-ai-api" type="url" class="regular-text code" name="<?php echo beyta_ai_field_name( 'api_base' ); ?>" value="<?php echo esc_attr( $s['api_base'] ); ?>" placeholder="http://127.0.0.1:4100">
							<p class="description"><?php esc_html_e( 'Server-to-server Express URL (never exposed to visitors). Usually http://127.0.0.1:4100 on the same server.', 'beyta-ai-assistant' ); ?></p>
						<?php endif; ?>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="beyta-ai-secret"><?php esc_html_e( 'Shared secret', 'beyta-ai-assistant' ); ?></label></th>
					<td>
						<?php if ( beyta_ai_secret_from_constant() ) : ?>
							<p><span class="dashicons dashicons-yes-alt" style="color:#00a32a"></span> <?php esc_html_e( 'Set via BEYTA_AI_SHARED_SECRET (wp-config.php or environment). This is the recommended setup.', 'beyta-ai-assistant' ); ?></p>
						<?php else : ?>
							<input id="beyta-ai-secret" type="password" class="regular-text code" autocomplete="new-password" name="<?php echo beyta_ai_field_name( 'shared_secret' ); ?>" value="" placeholder="<?php echo $has_secret ? esc_attr__( '•••••••• (saved — leave empty to keep)', 'beyta-ai-assistant' ) : esc_attr__( 'At least 32 random characters', 'beyta-ai-assistant' ); ?>">
							<?php if ( $has_secret ) : ?>
								<label style="margin-left:8px"><input type="checkbox" name="<?php echo beyta_ai_field_name( 'shared_secret_clear' ); ?>" value="1"> <?php esc_html_e( 'Remove', 'beyta-ai-assistant' ); ?></label>
							<?php endif; ?>
							<p class="description">
								<?php esc_html_e( 'Must match BEYTA_AI_SHARED_SECRET in beyta-backend/.env. Better: add this line to wp-config.php instead of saving it here:', 'beyta-ai-assistant' ); ?><br>
								<code>define( 'BEYTA_AI_SHARED_SECRET', 'your-long-random-secret' );</code>
							</p>
						<?php endif; ?>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'WordPress proxy', 'beyta-ai-assistant' ); ?></th>
					<td>
						<code><?php echo esc_html( untrailingslashit( rest_url( 'beyta-ai/v1' ) ) ); ?></code>
						<p class="description"><?php esc_html_e( 'The browser widget calls this WordPress REST namespace, which verifies the user and signs requests to Express.', 'beyta-ai-assistant' ); ?></p>
						<p style="margin-top:8px">
							<button type="button" class="button" id="beyta-ai-test-btn"><?php esc_html_e( 'Test Backend Connection', 'beyta-ai-assistant' ); ?></button>
							<span id="beyta-ai-test-result" style="margin-left:10px;font-weight:500;"></span>
						</p>
						<script>
						(function(){
							var btn = document.getElementById('beyta-ai-test-btn');
							var out = document.getElementById('beyta-ai-test-result');
							if (!btn || !out) return;
							btn.addEventListener('click', function(){
								btn.disabled = true;
								out.style.color = '#50575e';
								out.textContent = <?php echo wp_json_encode( __( 'Testing...', 'beyta-ai-assistant' ) ); ?>;
								fetch(<?php echo wp_json_encode( $health_url ); ?>, {
									credentials: 'same-origin',
									headers: { 'X-WP-Nonce': <?php echo wp_json_encode( $rest_nonce ); ?> }
								})
								.then(function(r){ return r.json().then(function(d){ return { ok: r.ok, data: d }; }); })
								.then(function(res){
									if (res.ok && res.data && res.data.success) {
										out.style.color = '#00a32a';
										out.textContent = 'Connected (DB: ' + (res.data.health && res.data.health.database || 'ok') + ', signed WP user #' + (res.data.auth && res.data.auth.user_id) + ')';
									} else {
										out.style.color = '#d63638';
										out.textContent = (res.data && (res.data.message || (res.data.auth && res.data.auth.message))) || 'Connection failed';
									}
								})
								.catch(function(err){
									out.style.color = '#d63638';
									out.textContent = err.message || 'Request failed';
								})
								.finally(function(){ btn.disabled = false; });
							});
						})();
						</script>
					</td>
				</tr>
			</table>

			<h2 class="title"><?php esc_html_e( 'Appearance', 'beyta-ai-assistant' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><label for="beyta-ai-primary"><?php esc_html_e( 'Primary color', 'beyta-ai-assistant' ); ?></label></th>
					<td>
						<input id="beyta-ai-primary" type="text" class="beyta-ai-color" name="<?php echo beyta_ai_field_name( 'color_primary' ); ?>" value="<?php echo esc_attr( $s['color_primary'] ); ?>" data-default-color="#1769d2">
						<p class="description"><?php esc_html_e( 'Buttons, selected options, send button. Empty = design default (#1769D2).', 'beyta-ai-assistant' ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="beyta-ai-navy"><?php esc_html_e( 'Header color', 'beyta-ai-assistant' ); ?></label></th>
					<td>
						<input id="beyta-ai-navy" type="text" class="beyta-ai-color" name="<?php echo beyta_ai_field_name( 'color_navy' ); ?>" value="<?php echo esc_attr( $s['color_navy'] ); ?>" data-default-color="#03307c">
						<p class="description"><?php esc_html_e( 'Header bar, user messages, headings. Empty = design default (#03307C).', 'beyta-ai-assistant' ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="beyta-ai-title"><?php esc_html_e( 'Assistant name', 'beyta-ai-assistant' ); ?></label></th>
					<td><input id="beyta-ai-title" type="text" class="regular-text" name="<?php echo beyta_ai_field_name( 'title' ); ?>" value="<?php echo esc_attr( $s['title'] ); ?>" placeholder="Beyta AI"></td>
				</tr>
				<tr>
					<th scope="row"><label for="beyta-ai-subtitle"><?php esc_html_e( 'Subtitle', 'beyta-ai-assistant' ); ?></label></th>
					<td><input id="beyta-ai-subtitle" type="text" class="regular-text" name="<?php echo beyta_ai_field_name( 'subtitle' ); ?>" value="<?php echo esc_attr( $s['subtitle'] ); ?>" placeholder="Your Personal Property Advisor"></td>
				</tr>
				<tr>
					<th scope="row"><label for="beyta-ai-pill"><?php esc_html_e( 'Welcome bubble text', 'beyta-ai-assistant' ); ?></label></th>
					<td>
						<input id="beyta-ai-pill" type="text" class="regular-text" name="<?php echo beyta_ai_field_name( 'pill_text' ); ?>" value="<?php echo esc_attr( $s['pill_text'] ); ?>" placeholder="Find your dream home with">
						<p class="description"><?php esc_html_e( 'Shown next to the floating button, followed by the assistant name.', 'beyta-ai-assistant' ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Font', 'beyta-ai-assistant' ); ?></th>
					<td><label><input type="checkbox" name="<?php echo beyta_ai_field_name( 'load_font' ); ?>" value="1" <?php checked( $s['load_font'], 1 ); ?>> <?php esc_html_e( 'Load Exo 2 from Google Fonts if the theme does not already', 'beyta-ai-assistant' ); ?></label></td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Maps', 'beyta-ai-assistant' ); ?></th>
					<td>
						<label><input type="checkbox" name="<?php echo beyta_ai_field_name( 'maps' ); ?>" value="1" <?php checked( $s['maps'], 1 ); ?>> <?php esc_html_e( 'Show Google Maps in property comparisons', 'beyta-ai-assistant' ); ?></label>
						<p class="description"><?php esc_html_e( 'Turn off if your cookie policy requires consent before loading Google services — a "View on Map" link is shown instead.', 'beyta-ai-assistant' ); ?></p>
					</td>
				</tr>
			</table>

			<?php submit_button(); ?>
		</form>
	</div>
	<?php
}
