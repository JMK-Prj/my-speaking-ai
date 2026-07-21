<script>
	import { onMount } from 'svelte';

	let note = $state('Hello from SvelteKit');
	let rows = $state([]);
	let status = $state('idle');
	let message = $state('');
	let lastResponse = $state(null);

	const statusText = $derived({
		idle: 'Ready',
		loading: 'Loading',
		saving: 'Saving',
		success: 'Connected',
		error: 'Error'
	}[status] || 'Ready');

	onMount(() => {
		loadRows();
	});

	async function loadRows() {
		status = 'loading';
		message = 'Requesting rows from Supabase...';

		try {
			const result = await apiRequest('/api/supabase-test');
			rows = result.rows || [];
			lastResponse = result;
			status = 'success';
			message = rows.length
				? `Loaded ${rows.length} test row${rows.length === 1 ? '' : 's'}.`
				: 'Connected, but no rows exist yet.';
		} catch (error) {
			status = 'error';
			message = getErrorMessage(error);
		}
	}

	async function insertRow() {
		status = 'saving';
		message = 'Inserting a test row...';

		try {
			const result = await apiRequest('/api/supabase-test', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ note })
			});
			lastResponse = result;
			await loadRows();
			message = 'Insert succeeded and the latest rows were reloaded.';
		} catch (error) {
			status = 'error';
			message = getErrorMessage(error);
		}
	}

	async function apiRequest(url, options = {}) {
		const response = await fetch(url, options);
		const data = await response.json().catch(() => ({}));

		if (!response.ok || !data.ok) {
			throw new Error(data.error || `${response.status} ${response.statusText}`);
		}

		return data;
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

	function getErrorMessage(error) {
		return error instanceof Error ? error.message : 'Unknown error';
	}
</script>

<svelte:head>
	<title>Supabase connection test</title>
	<meta name="description" content="Test Supabase REST connectivity from a SvelteKit server route." />
</svelte:head>

<main class="supabase-test-shell">
	<section class="test-panel" aria-labelledby="page-title">
		<header class="test-header">
			<div>
				<p class="eyebrow">Database check</p>
				<h1 id="page-title">Supabase connection test</h1>
			</div>
			<span class={`status-pill is-${status}`}>{statusText}</span>
		</header>

		<form class="test-form" onsubmit={(event) => { event.preventDefault(); insertRow(); }}>
			<label for="note">Test note</label>
			<div class="input-row">
				<input
					id="note"
					bind:value={note}
					maxlength="240"
					placeholder="Type a note to insert"
					disabled={status === 'saving'}
				/>
				<button type="submit" disabled={status === 'saving'}>Insert test row</button>
				<button type="button" class="secondary-button" onclick={loadRows} disabled={status === 'loading'}>
					Reload
				</button>
			</div>
		</form>

		<p class={`message is-${status}`}>{message}</p>

		<section class="rows-section" aria-labelledby="rows-title">
			<h2 id="rows-title">Latest rows</h2>
			{#if rows.length}
				<div class="rows-table" role="table" aria-label="Supabase connection test rows">
					<div class="row table-head" role="row">
						<span role="columnheader">Created</span>
						<span role="columnheader">Note</span>
						<span role="columnheader">ID</span>
					</div>
					{#each rows as row (row.id)}
						<div class="row" role="row">
							<span role="cell">{formatDate(row.created_at)}</span>
							<span role="cell">{row.note}</span>
							<span role="cell" class="row-id">{row.id}</span>
						</div>
					{/each}
				</div>
			{:else}
				<p class="empty-state">No rows to show yet.</p>
			{/if}
		</section>

		{#if lastResponse}
			<details class="response-details">
				<summary>Last API response</summary>
				<pre>{JSON.stringify(lastResponse, null, 2)}</pre>
			</details>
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

	.supabase-test-shell {
		min-height: 100vh;
		padding: 48px 20px;
	}

	.test-panel {
		width: min(1040px, 100%);
		margin: 0 auto;
	}

	.test-header,
	.input-row,
	.row {
		display: flex;
		align-items: center;
	}

	.test-header {
		justify-content: space-between;
		gap: 20px;
		margin-bottom: 32px;
	}

	.eyebrow {
		margin: 0 0 8px;
		color: #0f766e;
		font-size: 0.78rem;
		font-weight: 800;
		letter-spacing: 0;
		text-transform: uppercase;
	}

	h1,
	h2,
	p {
		margin-top: 0;
	}

	h1 {
		margin-bottom: 0;
		font-size: clamp(2rem, 4vw, 3.7rem);
		line-height: 1;
		letter-spacing: 0;
	}

	h2 {
		margin-bottom: 16px;
		font-size: 1.05rem;
	}

	.status-pill {
		flex: 0 0 auto;
		min-width: 104px;
		padding: 8px 12px;
		border: 1px solid #d6dce8;
		border-radius: 999px;
		background: #ffffff;
		color: #475569;
		font-size: 0.84rem;
		font-weight: 800;
		text-align: center;
	}

	.status-pill.is-success {
		border-color: #8bd8c5;
		background: #e7f8f3;
		color: #0f766e;
	}

	.status-pill.is-error {
		border-color: #fecaca;
		background: #fff1f2;
		color: #be123c;
	}

	.test-form {
		margin-bottom: 16px;
		padding: 20px;
		border: 1px solid #dce3ee;
		border-radius: 8px;
		background: #ffffff;
		box-shadow: 0 14px 36px rgba(18, 27, 46, 0.08);
	}

	label {
		display: block;
		margin-bottom: 10px;
		font-size: 0.88rem;
		font-weight: 800;
	}

	.input-row {
		gap: 10px;
	}

	input {
		min-width: 0;
		flex: 1 1 auto;
		height: 44px;
		padding: 0 12px;
		border: 1px solid #cbd5e1;
		border-radius: 8px;
		background: #ffffff;
		color: #172033;
		font: inherit;
	}

	button {
		flex: 0 0 auto;
		min-height: 44px;
		padding: 0 14px;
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
		opacity: 0.55;
	}

	.secondary-button {
		border: 1px solid #cbd5e1;
		background: #ffffff;
		color: #1f2937;
	}

	.secondary-button:hover:not(:disabled) {
		background: #eef2f7;
	}

	.message {
		min-height: 24px;
		margin-bottom: 28px;
		color: #475569;
		font-weight: 700;
	}

	.message.is-error {
		color: #be123c;
	}

	.rows-section {
		margin-bottom: 20px;
	}

	.rows-table {
		overflow: hidden;
		border: 1px solid #dce3ee;
		border-radius: 8px;
		background: #ffffff;
		box-shadow: 0 14px 36px rgba(18, 27, 46, 0.08);
	}

	.row {
		display: grid;
		grid-template-columns: 210px minmax(220px, 1fr) minmax(220px, 0.8fr);
		gap: 16px;
		padding: 14px 16px;
		border-top: 1px solid #edf1f6;
		font-size: 0.92rem;
	}

	.row:first-child {
		border-top: 0;
	}

	.table-head {
		background: #f0f4f8;
		color: #475569;
		font-size: 0.78rem;
		font-weight: 900;
		text-transform: uppercase;
	}

	.row-id {
		overflow-wrap: anywhere;
		color: #64748b;
		font-family:
			'SFMono-Regular',
			Consolas,
			'Liberation Mono',
			monospace;
		font-size: 0.82rem;
	}

	.empty-state,
	.response-details {
		border: 1px solid #dce3ee;
		border-radius: 8px;
		background: #ffffff;
	}

	.empty-state {
		padding: 20px;
		color: #64748b;
	}

	.response-details {
		padding: 14px 16px;
	}

	summary {
		cursor: pointer;
		font-weight: 800;
	}

	pre {
		overflow: auto;
		max-height: 320px;
		margin: 14px 0 0;
		padding: 14px;
		border-radius: 8px;
		background: #101827;
		color: #d7e2f2;
		font-size: 0.78rem;
		line-height: 1.5;
	}

	@media (max-width: 760px) {
		.supabase-test-shell {
			padding: 28px 14px;
		}

		.test-header,
		.input-row {
			align-items: stretch;
			flex-direction: column;
		}

		.status-pill,
		button {
			width: 100%;
		}

		.row {
			grid-template-columns: 1fr;
			gap: 6px;
		}

		.table-head {
			display: none;
		}
	}
</style>
