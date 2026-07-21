<script>
	let {
		canvas = $bindable(),
		fileInput = $bindable(),
		remoteAudio = $bindable(),
		realtimeModel,
		realtimeVoice,
		realtimeLabel,
		realtimeStateClass,
		elapsedLabel,
		isRealtimeMuted,
		canStartRealtime,
		canMuteRealtime,
		canStopRealtime,
		canStart,
		canPause,
		canResume,
		canStop,
		canReset,
		availableAudioDevices = [],
		selectedAudioDeviceId,
		inputPercent,
		isDragging,
		canUpload,
		startRealtimeSession,
		toggleRealtimeMute,
		stopRealtimeSession,
		startRecording,
		pauseRecording,
		resumeRecording,
		stopRecording,
		resetRecording,
		handleAudioDeviceChange,
		handleFileChange,
		handleDragOver,
		handleDragLeave,
		handleDrop,
		handleUploadKeydown,
		openFilePicker
	} = $props();
</script>

<section class="capture-panel" aria-label="음성 입력 제어">
	<div class="wave-panel">
		<canvas bind:this={canvas} class="wave-canvas" aria-label="실시간 음성 파형"></canvas>
		<div class="time-display" aria-label={`녹음 시간 ${elapsedLabel}`}>{elapsedLabel}</div>
	</div>

	<div class="realtime-card">
		<div class="realtime-card-header">
			<div>
				<h2>AI 회화 세션</h2>
				<p>{realtimeModel} · {realtimeVoice}</p>
			</div>
			<span class={`mini-badge ${realtimeStateClass}`}>{realtimeLabel}</span>
		</div>

		<div class="realtime-actions" aria-label="실시간 회화 버튼">
			<button
				type="button"
				class="control-button realtime-start"
				disabled={!canStartRealtime}
				onclick={startRealtimeSession}
				title="실시간 회화 시작"
				aria-label="실시간 회화 시작"
			>
				<span class="spark-icon" aria-hidden="true"></span>
				<span>회화 시작</span>
			</button>

			<button
				type="button"
				class="control-button"
				disabled={!canMuteRealtime}
				onclick={toggleRealtimeMute}
				title={isRealtimeMuted ? '마이크 켜기' : '마이크 끄기'}
				aria-label={isRealtimeMuted ? '마이크 켜기' : '마이크 끄기'}
				aria-pressed={isRealtimeMuted}
			>
				<span class={isRealtimeMuted ? 'mic-off-icon' : 'mic-icon'} aria-hidden="true"></span>
				<span>{isRealtimeMuted ? '마이크 켜기' : '마이크 끄기'}</span>
			</button>

			<button
				type="button"
				class="control-button secondary"
				disabled={!canStopRealtime}
				onclick={stopRealtimeSession}
				title="실시간 회화 종료"
				aria-label="실시간 회화 종료"
			>
				<span class="stop-icon" aria-hidden="true"></span>
				<span>회화 종료</span>
			</button>
		</div>

		<audio bind:this={remoteAudio} class="sr-only" autoplay playsinline aria-label="AI 음성 응답"></audio>
	</div>

	<div class="control-strip" aria-label="녹음 버튼">
		<button
			type="button"
			class="control-button record-button"
			disabled={!canStart}
			onclick={startRecording}
			title="녹음 시작"
			aria-label="녹음 시작"
		>
			<span class="record-icon" aria-hidden="true"></span>
			<span>녹음</span>
		</button>

		<button
			type="button"
			class="control-button"
			disabled={!canPause && !canResume}
			onclick={canPause ? pauseRecording : resumeRecording}
			title={canPause ? '일시정지' : '다시 녹음'}
			aria-label={canPause ? '일시정지' : '다시 녹음'}
		>
			<span class={canPause ? 'pause-icon' : 'resume-icon'} aria-hidden="true"></span>
			<span>{canPause ? '정지' : '재개'}</span>
		</button>

		<button
			type="button"
			class="control-button"
			disabled={!canStop}
			onclick={stopRecording}
			title="녹음 중지"
			aria-label="녹음 중지"
		>
			<span class="stop-icon" aria-hidden="true"></span>
			<span>중지</span>
		</button>

		<button
			type="button"
			class="control-button secondary"
			disabled={!canReset}
			onclick={resetRecording}
			title="초기화"
			aria-label="초기화"
		>
			<span class="reset-icon" aria-hidden="true"></span>
			<span>초기화</span>
		</button>
	</div>

	<div class="device-select-block">
		<label class="device-label" for="audio-device-select">마이크 장치</label>
		<select
			id="audio-device-select"
			class="device-select"
			value={selectedAudioDeviceId}
			onchange={handleAudioDeviceChange}
			disabled={!availableAudioDevices.length}
		>
			{#if availableAudioDevices.length}
				{#each availableAudioDevices as device (device.deviceId)}
					<option value={device.deviceId}>{device.label || '마이크'}</option>
				{/each}
			{:else}
				<option value="">장치 목록을 불러오는 중...</option>
			{/if}
		</select>
		<p class="device-hint">선택한 장치로 녹음과 실시간 회화를 진행합니다.</p>
	</div>

	<div class="level-block">
		<div class="level-label">
			<span>입력 레벨</span>
			<strong>{inputPercent}%</strong>
		</div>
		<div
			class="level-track"
			role="meter"
			aria-label="마이크 입력 레벨"
			aria-valuemin="0"
			aria-valuemax="100"
			aria-valuenow={inputPercent}
		>
			<span class="level-fill" style={`width: ${inputPercent}%`}></span>
		</div>
	</div>

	<input
		bind:this={fileInput}
		class="sr-only"
		type="file"
		accept="audio/*"
		onchange={handleFileChange}
	/>

	<button
		type="button"
		class={`drop-zone ${isDragging ? 'is-dragging' : ''}`}
		disabled={!canUpload}
		onclick={openFilePicker}
		ondragover={handleDragOver}
		ondragleave={handleDragLeave}
		ondrop={handleDrop}
		onkeydown={handleUploadKeydown}
		aria-label="기존 녹음 파일 가져오기"
	>
		<span class="upload-icon" aria-hidden="true"></span>
		<span>기존 녹음 파일 가져오기</span>
	</button>
</section>
