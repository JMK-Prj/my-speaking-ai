<script>
	let mode = $state('login');
	let email = $state('');
	let password = $state('');
	let message = $state('');
	let status = $state('idle');

	const isSignup = $derived(mode === 'signup');
	const isBusy = $derived(status === 'loading');
	const submitLabel = $derived(isSignup ? 'Create account' : 'Sign in');
	const pageTitle = $derived(isSignup ? 'Create your account' : 'Sign in');
	const nextPath = $derived(getNextPath());

	async function submitAuth() {
		status = 'loading';
		message = '';

		try {
			const response = await fetch(`/api/auth/${isSignup ? 'signup' : 'login'}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ email, password })
			});
			const data = await response.json().catch(() => ({}));

			if (!response.ok || !data.ok) {
				throw new Error(data.error || `${response.status} ${response.statusText}`);
			}

			status = 'success';
			message = data.message || 'Authentication succeeded.';

			if (data.authenticated) {
				window.location.href = nextPath;
			}
		} catch (error) {
			status = 'error';
			message = error instanceof Error ? error.message : 'Authentication failed.';
		}
	}

	function switchMode(nextMode) {
		mode = nextMode;
		status = 'idle';
		message = '';
	}

	function getNextPath() {
		if (typeof window === 'undefined') return '/account';

		const next = new URLSearchParams(window.location.search).get('next');

		if (!next || !next.startsWith('/') || next.startsWith('//')) {
			return '/account';
		}

		return next;
	}
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content="Sign up or log in with Supabase Auth." />
</svelte:head>

<main class="auth-shell">
	<section class="auth-panel" aria-labelledby="auth-title">
		<header class="auth-header">
			<div>
				<p class="eyebrow">Account</p>
				<h1 id="auth-title">{pageTitle}</h1>
			</div>
		</header>

		<div class="mode-tabs" role="tablist" aria-label="Authentication mode">
			<button
				type="button"
				class:active={mode === 'login'}
				role="tab"
				aria-selected={mode === 'login'}
				onclick={() => switchMode('login')}
			>
				Login
			</button>
			<button
				type="button"
				class:active={mode === 'signup'}
				role="tab"
				aria-selected={mode === 'signup'}
				onclick={() => switchMode('signup')}
			>
				Signup
			</button>
		</div>

		<form class="auth-form" onsubmit={(event) => { event.preventDefault(); submitAuth(); }}>
			<label for="email">Email</label>
			<input
				id="email"
				type="email"
				autocomplete="email"
				bind:value={email}
				placeholder="you@example.com"
				disabled={isBusy}
				required
			/>

			<label for="password">Password</label>
			<input
				id="password"
				type="password"
				autocomplete={isSignup ? 'new-password' : 'current-password'}
				bind:value={password}
				minlength={isSignup ? 6 : undefined}
				placeholder="At least 6 characters"
				disabled={isBusy}
				required
			/>

			<button class="submit-button" type="submit" disabled={isBusy}>
				{isBusy ? 'Please wait...' : submitLabel}
			</button>
		</form>

		{#if message}
			<p class={`auth-message is-${status}`}>{message}</p>
		{/if}
	</section>
</main>

<style>
	:global(body) {
		margin: 0;
		background: #f6f8fb;
		color: #172033;
		font-family:
			Inter,
			ui-sans-serif,
			system-ui,
			-apple-system,
			BlinkMacSystemFont,
			'Segoe UI',
			sans-serif;
	}

	.auth-shell {
		display: grid;
		min-height: 100vh;
		place-items: center;
		padding: 32px 18px;
	}

	.auth-panel {
		width: min(460px, 100%);
		padding: 24px;
		border: 1px solid #dce3ee;
		border-radius: 8px;
		background: #ffffff;
		box-shadow: 0 18px 48px rgba(18, 27, 46, 0.1);
	}

	.auth-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 18px;
		margin-bottom: 22px;
	}

	.eyebrow {
		margin: 0 0 8px;
		color: #0f766e;
		font-size: 0.78rem;
		font-weight: 800;
		letter-spacing: 0;
		text-transform: uppercase;
	}

	h1 {
		margin: 0;
		font-size: 2rem;
		line-height: 1.05;
		letter-spacing: 0;
	}

	.mode-tabs {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 6px;
		margin-bottom: 20px;
		padding: 4px;
		border-radius: 8px;
		background: #eef2f7;
	}

	.mode-tabs button,
	.submit-button {
		min-height: 42px;
		border: 0;
		border-radius: 8px;
		font: inherit;
		font-weight: 800;
		cursor: pointer;
	}

	.mode-tabs button {
		background: transparent;
		color: #475569;
	}

	.mode-tabs button.active {
		background: #ffffff;
		color: #172033;
		box-shadow: 0 1px 4px rgba(18, 27, 46, 0.12);
	}

	.auth-form {
		display: grid;
		gap: 10px;
	}

	label {
		font-size: 0.88rem;
		font-weight: 800;
	}

	input {
		height: 44px;
		margin-bottom: 6px;
		padding: 0 12px;
		border: 1px solid #cbd5e1;
		border-radius: 8px;
		background: #ffffff;
		color: #172033;
		font: inherit;
	}

	input:focus {
		border-color: #0f766e;
		box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.14);
		outline: 0;
	}

	.submit-button {
		margin-top: 6px;
		background: #164e63;
		color: #ffffff;
	}

	.submit-button:hover:not(:disabled) {
		background: #0f3e4f;
	}

	button:disabled,
	input:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}

	.auth-message {
		margin: 18px 0 0;
		padding: 12px;
		border-radius: 8px;
		background: #f1f5f9;
		color: #334155;
		font-weight: 700;
	}

	.auth-message.is-success {
		background: #e7f8f3;
		color: #0f766e;
	}

	.auth-message.is-error {
		background: #fff1f2;
		color: #be123c;
	}

	@media (max-width: 520px) {
		.auth-panel {
			padding: 20px;
		}

		.auth-header {
			align-items: stretch;
			flex-direction: column;
		}

	}
</style>
