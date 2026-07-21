<script>
	import { resolve } from '$app/paths';
	import SpeakingAiPage from '$lib/components/SpeakingAiPage.svelte';

	let { data } = $props();
	let logoutStatus = $state('idle');
	let logoutMessage = $state('');

	async function logout() {
		logoutStatus = 'loading';
		logoutMessage = '';

		try {
			const response = await fetch('/api/auth/logout', { method: 'POST' });
			const result = await response.json().catch(() => ({}));

			if (!response.ok || !result.ok) {
				throw new Error(result.error || `${response.status} ${response.statusText}`);
			}

			window.location.href = resolve('/auth');
		} catch (error) {
			logoutStatus = 'error';
			logoutMessage = error instanceof Error ? error.message : 'Logout failed.';
		}
	}
</script>

<SpeakingAiPage user={data.user} {logoutStatus} {logoutMessage} {logout} />
