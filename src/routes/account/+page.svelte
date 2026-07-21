<script>
	import { resolve } from '$app/paths';

	let { data } = $props();
	let status = $state('idle');
	let message = $state('');

	async function logout() {
		status = 'loading';
		message = '';

		try {
			const response = await fetch('/api/auth/logout', { method: 'POST' });
			const result = await response.json().catch(() => ({}));

			if (!response.ok || !result.ok) {
				throw new Error(result.error || `${response.status} ${response.statusText}`);
			}

			window.location.href = '/auth';
		} catch (error) {
			status = 'error';
			message = error instanceof Error ? error.message : 'Logout failed.';
		}
	}

	function formatDate(value) {
		if (!value) return '-';

		try {
			return new Intl.DateTimeFormat('ko-KR', {
				dateStyle: 'medium',
				timeStyle: 'medium'
			}).format(new Date(value));
		} catch {
			return value;
		}
	}
</script>

<svelte:head>
	<title>Account</title>
	<meta name="description" content="Signed-in account page." />
</svelte:head>

<main class="account-shell">
	<section class="account-panel" aria-labelledby="account-title">
		<header class="account-header">
			<div>
				<p class="eyebrow">Signed in</p>
				<h1 id="account-title">Account</h1>
			</div>
			<a href={resolve('/')} class="home-link">Home</a>
		</header>

		<div class="account-grid">
			<div>
				<span>Email</span>
				<strong>{data.user.email}</strong>
			</div>
			<div>
				<span>User ID</span>
				<strong>{data.user.id}</strong>
			</div>
			<div>
				<span>Email confirmed</span>
				<strong>{formatDate(data.user.email_confirmed_at)}</strong>
			</div>
			<div>
				<span>Last sign in</span>
				<strong>{formatDate(data.user.last_sign_in_at)}</strong>
			</div>
		</div>

		<button type="button" onclick={logout} disabled={status === 'loading'}>
			{status === 'loading' ? 'Signing out...' : 'Sign out'}
		</button>

		{#if message}
			<p class="account-message is-error">{message}</p>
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

	.account-shell {
		min-height: 100vh;
		padding: 48px 20px;
	}

	.account-panel {
		width: min(820px, 100%);
		margin: 0 auto;
	}

	.account-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 20px;
		margin-bottom: 26px;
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
		font-size: clamp(2rem, 4vw, 3.4rem);
		line-height: 1;
		letter-spacing: 0;
	}

	.home-link {
		flex: 0 0 auto;
		padding: 8px 10px;
		border: 1px solid #cbd5e1;
		border-radius: 8px;
		background: #ffffff;
		color: #164e63;
		font-size: 0.88rem;
		font-weight: 800;
		text-decoration: none;
	}

	.account-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
		margin-bottom: 20px;
	}

	.account-grid div {
		display: grid;
		gap: 6px;
		min-width: 0;
		padding: 16px;
		border: 1px solid #dce3ee;
		border-radius: 8px;
		background: #ffffff;
		box-shadow: 0 14px 36px rgba(18, 27, 46, 0.08);
	}

	.account-grid span {
		color: #64748b;
		font-size: 0.78rem;
		font-weight: 800;
		text-transform: uppercase;
	}

	.account-grid strong {
		overflow-wrap: anywhere;
	}

	button {
		min-height: 44px;
		padding: 0 16px;
		border: 0;
		border-radius: 8px;
		background: #164e63;
		color: #ffffff;
		font: inherit;
		font-weight: 800;
		cursor: pointer;
	}

	button:hover:not(:disabled) {
		background: #0f3e4f;
	}

	button:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}

	.account-message {
		margin: 18px 0 0;
		padding: 12px;
		border-radius: 8px;
		font-weight: 700;
	}

	.account-message.is-error {
		background: #fff1f2;
		color: #be123c;
	}

	@media (max-width: 680px) {
		.account-shell {
			padding: 32px 14px;
		}

		.account-header {
			align-items: stretch;
			flex-direction: column;
		}

		.home-link,
		button {
			width: 100%;
			text-align: center;
		}

		.account-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
