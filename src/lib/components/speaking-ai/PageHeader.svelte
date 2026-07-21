<script>
	import { resolve } from '$app/paths';

	let {
		stateClass,
		statusLabel,
		realtimeStateClass,
		realtimeLabel,
		user = null,
		logoutStatus = 'idle',
		logoutMessage = '',
		logout = () => {}
	} = $props();
</script>

<header class="app-header">
	<div>
		<p class="eyebrow">Speaking AI Studio</p>
		<h1 id="page-title">실시간 영어회화</h1>
		<p class="lede">마이크로 말하면 AI 튜터가 듣고, 영어로 바로 대답합니다.</p>
	</div>

	<div class="header-side">
		{#if user}
			<div class="header-account" aria-label="Account controls">
				<div class="account-summary">
					<span>Signed in</span>
					<strong>{user.email}</strong>
				</div>
				<nav class="account-actions" aria-label="Account navigation">
					<a href={resolve('/account')}>Account</a>
					<button type="button" onclick={logout} disabled={logoutStatus === 'loading'}>
						{logoutStatus === 'loading' ? 'Signing out...' : 'Logout'}
					</button>
				</nav>
				{#if logoutMessage}
					<p class="account-message">{logoutMessage}</p>
				{/if}
			</div>
		{/if}

		<div class="header-statuses">
		<div class={`state-pill ${stateClass}`} aria-live="polite">
			<span class="status-dot" aria-hidden="true"></span>
			녹음 {statusLabel}
		</div>
		<div class={`state-pill realtime ${realtimeStateClass}`} aria-live="polite">
			<span class="status-dot" aria-hidden="true"></span>
			회화 {realtimeLabel}
		</div>
		</div>
	</div>
</header>
