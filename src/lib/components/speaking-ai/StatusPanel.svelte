<script>
	import { formatDebugEntry } from '../speakingAiPage.js';

	let {
		savedAt,
		realtimeLabel,
		statusLabel,
		permissionLabel,
		sourceLabel,
		selectedAudioDeviceLabel,
		durationLabel,
		sizeLabel,
		typeLabel,
		errorMessage,
		realtimeMessage,
		realtimeState,
		recordingState,
		debugEntries = [],
		transcriptItems = [],
		assistantDraft,
		userDraft,
		audioUrl,
		copyDebugEntries,
		clearDebugEntries,
		updateAudioDuration,
		downloadAudio
	} = $props();
</script>

<aside class="status-panel" aria-label="상태와 대화 기록">
	<div class="panel-heading">
		<h2>상태 점검</h2>
		<span>{savedAt || '새 입력 대기'}</span>
	</div>

	<dl class="status-list">
		<div>
			<dt>회화 상태</dt>
			<dd>{realtimeLabel}</dd>
		</div>
		<div>
			<dt>녹음 상태</dt>
			<dd>{statusLabel}</dd>
		</div>
		<div>
			<dt>마이크 권한</dt>
			<dd>{permissionLabel}</dd>
		</div>
		<div>
			<dt>입력 방식</dt>
			<dd>{sourceLabel}</dd>
		</div>
		<div>
			<dt>입력 장치</dt>
			<dd>{selectedAudioDeviceLabel}</dd>
		</div>
		<div>
			<dt>길이</dt>
			<dd>{durationLabel}</dd>
		</div>
		<div>
			<dt>파일 크기</dt>
			<dd>{sizeLabel}</dd>
		</div>
		<div>
			<dt>오디오 형식</dt>
			<dd>{typeLabel}</dd>
		</div>
	</dl>

	{#if errorMessage}
		<p class="notice error" role="alert">{errorMessage}</p>
	{:else if realtimeMessage && realtimeState === 'error'}
		<p class="notice error" role="alert">{realtimeMessage}</p>
	{:else if realtimeMessage}
		<p class="notice live" aria-live="polite">{realtimeMessage}</p>
	{:else if recordingState === 'recording'}
		<p class="notice live" aria-live="polite">마이크 입력이 들어오고 있습니다.</p>
	{:else if recordingState === 'paused'}
		<p class="notice pause" aria-live="polite">녹음이 잠시 멈춰 있습니다.</p>
	{/if}

	<div class="debug-panel">
		<div class="debug-header">
			<h3>API 디버그</h3>
			<div class="debug-actions">
				<button type="button" onclick={copyDebugEntries} disabled={!debugEntries.length}>복사</button>
				<button type="button" onclick={clearDebugEntries} disabled={!debugEntries.length}>지우기</button>
			</div>
		</div>

		{#if debugEntries.length}
			<div class="debug-list" aria-live="polite">
				{#each debugEntries.slice().reverse() as entry (entry.id)}
					<article class={`debug-entry ${entry.level}`}>
						<div class="debug-entry-header">
							<span>{entry.level}</span>
							<strong>{entry.label}</strong>
							<time>{new Date(entry.time).toLocaleTimeString('ko-KR')}</time>
						</div>
						<pre>{formatDebugEntry(entry)}</pre>
					</article>
				{/each}
			</div>
		{:else}
			<div class="empty-state compact">
				<span class="empty-icon" aria-hidden="true"></span>
				<p>아직 API 통신 로그가 없습니다.</p>
			</div>
		{/if}
	</div>

	<div class="conversation-panel">
		<h3>실시간 대화</h3>

		{#if transcriptItems.length || assistantDraft || userDraft}
			<div class="transcript-list" aria-live="polite">
				{#each transcriptItems as item (item.id)}
					<article class={`transcript-item ${item.role}`}>
						<span>{item.role === 'user' ? 'You' : 'AI'}</span>
						<p>{item.text}</p>
						<time>{item.time}</time>
					</article>
				{/each}

				{#if userDraft}
					<article class="transcript-item user draft">
						<span>You</span>
						<p>{userDraft}</p>
					</article>
				{/if}

				{#if assistantDraft}
					<article class="transcript-item assistant draft">
						<span>AI</span>
						<p>{assistantDraft}</p>
					</article>
				{/if}
			</div>
		{:else}
			<div class="empty-state compact">
				<span class="empty-icon" aria-hidden="true"></span>
				<p>아직 대화 기록이 없습니다.</p>
			</div>
		{/if}
	</div>

	<div class="playback-panel">
		<h3>입력된 음성</h3>

		{#if audioUrl}
			<audio src={audioUrl} controls onloadedmetadata={updateAudioDuration}></audio>
			<button type="button" class="download-button" onclick={downloadAudio}>
				<span class="download-icon" aria-hidden="true"></span>
				<span>내려받기</span>
			</button>
		{:else}
			<div class="empty-state">
				<span class="empty-icon" aria-hidden="true"></span>
				<p>아직 입력된 음성이 없습니다.</p>
			</div>
		{/if}
	</div>
</aside>
