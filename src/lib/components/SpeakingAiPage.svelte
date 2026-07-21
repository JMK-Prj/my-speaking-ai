<script>
	import { onMount } from 'svelte';
	import CapturePanel from './speaking-ai/CapturePanel.svelte';
	import PageHeader from './speaking-ai/PageHeader.svelte';
	import StatusPanel from './speaking-ai/StatusPanel.svelte';
	import {
		REALTIME_MODEL,
		REALTIME_VOICE,
		ENGLISH_TUTOR_INSTRUCTIONS,
		STATUS_LABELS,
		REALTIME_LABELS,
		PERMISSION_LABELS,
		buildRealtimeMultipartBody,
		buildRealtimeSessionConfig,
		describeMicrophoneError,
		formatBytes,
		formatDateTime,
		formatDuration,
		formatOpenAiErrorForMessage,
		getErrorMessage,
		getFileExtension,
		pickPreferredAudioDevice,
		getResponseHeaders,
		getSourceLabel,
		getSupportedMimeType,
		isAudioFile,
		parseRealtimeAnswer,
		parseMaybeJson,
		redactDebugValue,
		requestMicrophoneStream,
		summarizeRequestHeaders,
		summarizeSdp,
		summarizeSessionConfig,
		truncateDebugText,
		waitForIceGatheringComplete
	} from './speakingAiPage.js';
	import './speakingAiPage.css';

	let {
		user = null,
		logoutStatus = 'idle',
		logoutMessage = '',
		logout = () => {}
	} = $props();

	let recordingState = $state('idle');
	let realtimeState = $state('idle');
	let permissionState = $state('unknown');
	let hasMediaSupport = $state(false);
	let errorMessage = $state('');
	let realtimeMessage = $state('');
	let elapsedMs = $state(0);
	let inputLevel = $state(0);
	let audioUrl = $state('');
	let audioBlob = $state(null);
	let audioFileName = $state('');
	let audioMimeType = $state('');
	let audioDurationMs = $state(0);
	let sourceType = $state('none');
	let savedAt = $state('');
	let availableAudioDevices = $state([]);
	let selectedAudioDeviceId = $state('');
	let isDragging = $state(false);
	let transcriptItems = $state([]);
	let debugEntries = $state([]);
	let assistantDraft = $state('');
	let userDraft = $state('');
	let canvas = $state();
	let fileInput = $state();
	let remoteAudio = $state();

	let stream;
	let mediaRecorder;
	let audioContext;
	let analyser;
	let sourceNode;
	let animationFrame = 0;
	let timerId = 0;
	let startedAt = 0;
	let elapsedBeforePause = 0;
	let chunks = [];
	let realtimePeerConnection;
	let realtimeDataChannel;
	let realtimeStatsTimer = 0;
	let realtimeStatsCheckCount = 0;
	let lastOutboundAudioStats = null;
	let inputLevelCheckTimer = 0;
	let inputLevelCheckPeak = 0;
	let inputLevelCheckStartedAt = 0;
	let inputLevelCheckLabel = '';

	let statusLabel = $derived(STATUS_LABELS[recordingState] ?? STATUS_LABELS.idle);
	let realtimeLabel = $derived(REALTIME_LABELS[realtimeState] ?? REALTIME_LABELS.idle);
	let permissionLabel = $derived(PERMISSION_LABELS[permissionState] ?? PERMISSION_LABELS.unknown);
	let elapsedLabel = $derived(formatDuration(elapsedMs));
	let durationLabel = $derived(audioDurationMs ? formatDuration(audioDurationMs) : audioUrl ? elapsedLabel : '-');
	let inputPercent = $derived(Math.min(100, Math.round(inputLevel * 100)));
	let sizeLabel = $derived(audioBlob ? formatBytes(audioBlob.size) : '-');
	let typeLabel = $derived(audioMimeType || '-');
	let sourceLabel = $derived(getSourceLabel(sourceType));
	let stateClass = $derived(`is-${recordingState}`);
	let realtimeStateClass = $derived(`is-${realtimeState}`);
	let isRecording = $derived(recordingState === 'recording');
	let isPaused = $derived(recordingState === 'paused');
	let isBusy = $derived(recordingState === 'requesting' || recordingState === 'processing');
	let isRealtimeActive = $derived(realtimeState === 'connecting' || realtimeState === 'connected' || realtimeState === 'muted');
	let isRealtimeMuted = $derived(realtimeState === 'muted');
	let selectedAudioDeviceLabel = $derived(
		availableAudioDevices.find((device) => device.deviceId === selectedAudioDeviceId)?.label ||
		availableAudioDevices[0]?.label ||
		'기본 장치'
	);
	let canStart = $derived(hasMediaSupport && !isRecording && !isPaused && !isBusy && !isRealtimeActive);
	let canPause = $derived(isRecording);
	let canResume = $derived(isPaused);
	let canStop = $derived(isRecording || isPaused);
	let canReset = $derived(Boolean(audioUrl || errorMessage) && !isBusy && !isRealtimeActive);
	let canUpload = $derived(!isRecording && !isPaused && !isBusy && !isRealtimeActive);
	let canStartRealtime = $derived(hasMediaSupport && !isRecording && !isPaused && !isBusy && !isRealtimeActive);
	let canMuteRealtime = $derived(realtimeState === 'connected' || realtimeState === 'muted');
	let canStopRealtime = $derived(isRealtimeActive || realtimeState === 'error');
	let downloadName = $derived(audioFileName || `voice-recording.${getFileExtension(audioMimeType)}`);

	onMount(() => {
		hasMediaSupport = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
		permissionState = hasMediaSupport ? 'unknown' : 'unsupported';
		paintStaticWaveform('idle');
		loadAudioDevices();

		const handleResize = () => {
			if (recordingState !== 'recording' && !isRealtimeActive) {
				paintStaticWaveform(audioUrl ? 'ready' : 'idle');
			}
		};

		window.addEventListener('resize', handleResize);

		return () => {
			window.removeEventListener('resize', handleResize);
			resetActiveRecorder();
			stopRealtimeInternals();
			clearCapturedAudio();
		};
	});

	async function loadAudioDevices() {
		if (!navigator.mediaDevices?.enumerateDevices) {
			return;
		}

		try {
			const devices = await navigator.mediaDevices.enumerateDevices();
			availableAudioDevices = devices.filter((device) => device.kind === 'audioinput');

			if (!selectedAudioDeviceId) {
				const preferredDevice = pickPreferredAudioDevice(availableAudioDevices);
				selectedAudioDeviceId = preferredDevice?.deviceId || '';
			}
		} catch (error) {
			addDebugEntry('warn', 'Audio input devices unavailable', {
				message: getErrorMessage(error)
			});
		}
	}

	function handleAudioDeviceChange(event) {
		selectedAudioDeviceId = event.currentTarget.value;
		addDebugEntry('info', 'Audio input device changed', {
			deviceId: selectedAudioDeviceId,
			label: availableAudioDevices.find((device) => device.deviceId === selectedAudioDeviceId)?.label || ''
		});
	}

	async function startRealtimeSession() {
		if (!hasMediaSupport) {
			realtimeMessage = '이 브라우저에서는 실시간 마이크 연결을 지원하지 않습니다.';
			realtimeState = 'error';
			return;
		}

		resetActiveRecorder();
		stopRealtimeInternals();
		errorMessage = '';
		realtimeMessage = '';
		userDraft = '';
		assistantDraft = '';
		transcriptItems = [];
		realtimeState = 'connecting';
		addDebugEntry('info', 'Realtime session start', {
			model: REALTIME_MODEL,
			voice: REALTIME_VOICE,
			instructionsLength: ENGLISH_TUTOR_INSTRUCTIONS.trim().length
		});

		try {
			const tokenResult = await debugFetch('POST /api/realtime-token', '/api/realtime-token', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model: REALTIME_MODEL,
					voice: REALTIME_VOICE,
					instructions: ENGLISH_TUTOR_INSTRUCTIONS
				})
			}, {
				request: {
					model: REALTIME_MODEL,
					voice: REALTIME_VOICE,
					instructionsLength: ENGLISH_TUTOR_INSTRUCTIONS.trim().length
				}
			});
			const tokenData = tokenResult.bodyJson || {};

			if (!tokenResult.ok) {
				throw new Error(tokenData.error || 'Realtime 토큰을 발급하지 못했습니다.');
			}

			if (!tokenData.client_secret) {
				throw new Error('Realtime 연결에 필요한 client secret이 없습니다.');
			}

			realtimePeerConnection = new RTCPeerConnection();
			realtimePeerConnection.onconnectionstatechange = handleRealtimeConnectionState;
			realtimePeerConnection.oniceconnectionstatechange = handleRealtimeIceState;
			realtimePeerConnection.onsignalingstatechange = handleRealtimeSignalingState;
			realtimePeerConnection.onicegatheringstatechange = handleRealtimeIceGatheringState;
			realtimePeerConnection.ontrack = handleRemoteTrack;
			addDebugEntry('info', 'RTCPeerConnection created', {
				connectionState: realtimePeerConnection.connectionState,
				iceConnectionState: realtimePeerConnection.iceConnectionState,
				signalingState: realtimePeerConnection.signalingState
			});

			realtimeDataChannel = realtimePeerConnection.createDataChannel('oai-events');
			realtimeDataChannel.addEventListener('open', markRealtimeConnected);
			realtimeDataChannel.addEventListener('message', handleRealtimeMessage);
			realtimeDataChannel.addEventListener('close', handleRealtimeDataChannelClose);
			realtimeDataChannel.addEventListener('error', () => {
				realtimeMessage = 'Realtime 이벤트 채널에서 문제가 발생했습니다.';
				realtimeState = 'error';
				addDebugEntry('error', 'Realtime data channel error', {
					readyState: realtimeDataChannel?.readyState
				});
			});

			stream = await requestMicrophoneStream(undefined, selectedAudioDeviceId);

			permissionState = 'granted';
			await loadAudioDevices();
			addDebugEntry('success', 'Microphone stream granted', {
				audioTracks: stream.getAudioTracks().map((track) => ({
					enabled: track.enabled,
					label: track.label,
					readyState: track.readyState
				}))
			});

			for (const track of stream.getAudioTracks()) {
				realtimePeerConnection.addTrack(track, stream);
			}

			await setupVisualizer(stream);
			startInputLevelCheck('Realtime microphone input level');

			const offer = await realtimePeerConnection.createOffer();
			await realtimePeerConnection.setLocalDescription(offer);
			addDebugEntry('info', 'WebRTC offer created', {
				type: offer.type,
				sdp: summarizeSdp(offer.sdp)
			});

			await waitForIceGatheringComplete(realtimePeerConnection, { onDebug: addDebugEntry });
			const completedOfferSdp = realtimePeerConnection.localDescription?.sdp || offer.sdp;
			addDebugEntry('info', 'WebRTC offer ready for OpenAI', {
				type: realtimePeerConnection.localDescription?.type || offer.type,
				sdp: summarizeSdp(completedOfferSdp)
			});

			const answerSdp = await createRealtimeCall(tokenData.client_secret, completedOfferSdp);
			await realtimePeerConnection.setRemoteDescription({
				type: 'answer',
				sdp: answerSdp
			});
			addDebugEntry('success', 'Remote SDP answer applied', {
				sdp: summarizeSdp(answerSdp),
				signalingState: realtimePeerConnection.signalingState
			});

			startRealtimeStatsMonitor();
			markRealtimeConnected();
		} catch (error) {
			realtimeMessage = getErrorMessage(error);
			realtimeState = 'error';
			reportInputLevelCheck('Realtime microphone input level before failure');
			addDebugEntry('error', 'Realtime session failed', {
				message: getErrorMessage(error)
			});
			stopRealtimeInternals();
			paintStaticWaveform(audioUrl ? 'ready' : 'idle');
		}
	}

	async function createRealtimeCall(clientSecret, offerSdp) {
		const sessionConfig = buildRealtimeSessionConfig();
		const multipart = buildRealtimeMultipartBody({
			sdp: offerSdp,
			session: sessionConfig
		});

		const callResult = await debugFetch('POST OpenAI /v1/realtime/calls', 'https://api.openai.com/v1/realtime/calls', {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${clientSecret}`,
				'Content-Type': `multipart/form-data; boundary=${multipart.boundary}`
			},
			body: multipart.body
		}, {
			request: {
				contentType: `multipart/form-data; boundary=${multipart.boundary}`,
				formParts: [
					{ name: 'sdp', type: 'application/sdp', summary: summarizeSdp(offerSdp) },
					{ name: 'session', type: 'application/json', value: summarizeSessionConfig(sessionConfig) }
				]
			}
		});

		if (callResult.ok) {
			return parseRealtimeAnswer(callResult);
		}

		throw new Error(
			[
				`OpenAI Realtime WebRTC 연결에 실패했습니다.`,
				`/v1/realtime/calls: ${callResult.status} ${callResult.statusText}`,
				formatOpenAiErrorForMessage(callResult)
			]
				.filter(Boolean)
				.join('\n')
		);
	}

	async function debugFetch(label, url, options = {}, details = {}) {
		const startedAtMs = performance.now();
		addDebugEntry('request', label, {
			url,
			method: options.method || 'GET',
			headers: summarizeRequestHeaders(options.headers),
			...details
		});

		try {
			const response = await fetch(url, options);
			const bodyText = await response.text();
			const bodyJson = parseMaybeJson(bodyText);
			const result = {
				ok: response.ok,
				status: response.status,
				statusText: response.statusText,
				contentType: response.headers.get('content-type') || '',
				headers: getResponseHeaders(response),
				bodyText,
				bodyJson
			};

			addDebugEntry(response.ok ? 'success' : 'error', label, {
				url,
				method: options.method || 'GET',
				status: response.status,
				statusText: response.statusText,
				durationMs: Math.round(performance.now() - startedAtMs),
				headers: result.headers,
				response: bodyJson ?? truncateDebugText(bodyText)
			});

			return result;
		} catch (error) {
			addDebugEntry('error', label, {
				url,
				method: options.method || 'GET',
				durationMs: Math.round(performance.now() - startedAtMs),
				networkError: getErrorMessage(error)
			});
			throw error;
		}
	}

	function addDebugEntry(level, label, details = {}) {
		debugEntries = [
			...debugEntries,
			{
				id: crypto.randomUUID(),
				time: new Date().toISOString(),
				level,
				label,
				details: redactDebugValue(details)
			}
		].slice(-80);
	}

	function clearDebugEntries() {
		debugEntries = [];
	}

	async function copyDebugEntries() {
		const payload = JSON.stringify(debugEntries, null, 2);

		try {
			await navigator.clipboard.writeText(payload);
			realtimeMessage = '디버그 로그를 클립보드에 복사했습니다.';
		} catch {
			realtimeMessage = '브라우저가 클립보드 복사를 허용하지 않았습니다.';
		}
	}

	function startRealtimeStatsMonitor() {
		stopRealtimeStatsMonitor();

		if (!realtimePeerConnection) return;

		realtimeStatsCheckCount = 0;
		lastOutboundAudioStats = null;

		realtimeStatsTimer = window.setInterval(async () => {
			if (!realtimePeerConnection || realtimePeerConnection.connectionState === 'closed') {
				stopRealtimeStatsMonitor();
				return;
			}

			realtimeStatsCheckCount += 1;

			try {
				const stats = await realtimePeerConnection.getStats();
				const outboundAudio = [...stats.values()].find(
					(report) => report.type === 'outbound-rtp' && (report.kind === 'audio' || report.mediaType === 'audio')
				);

				if (!outboundAudio) {
					if (realtimeStatsCheckCount <= 3) {
						addDebugEntry('warn', 'Outbound audio RTP stats not found yet', {
							check: realtimeStatsCheckCount,
							connectionState: realtimePeerConnection.connectionState,
							iceConnectionState: realtimePeerConnection.iceConnectionState
						});
					}
					return;
				}

				const current = {
					bytesSent: Number(outboundAudio.bytesSent || 0),
					packetsSent: Number(outboundAudio.packetsSent || 0),
					timestamp: Number(outboundAudio.timestamp || performance.now())
				};
				const delta = lastOutboundAudioStats
					? {
							bytesSent: current.bytesSent - lastOutboundAudioStats.bytesSent,
							packetsSent: current.packetsSent - lastOutboundAudioStats.packetsSent,
							elapsedMs: Math.round(current.timestamp - lastOutboundAudioStats.timestamp)
						}
					: null;
				const hasAudioMovement = Boolean(delta && (delta.bytesSent > 0 || delta.packetsSent > 0));

				if (realtimeStatsCheckCount <= 4 || hasAudioMovement) {
					addDebugEntry(hasAudioMovement ? 'success' : 'warn', 'Outbound audio RTP stats', {
						check: realtimeStatsCheckCount,
						current,
						delta,
						trackStates: stream?.getAudioTracks().map((track) => ({
							enabled: track.enabled,
							readyState: track.readyState,
							muted: track.muted
						}))
					});
				}

				lastOutboundAudioStats = current;
			} catch (error) {
				addDebugEntry('error', 'Failed to read WebRTC audio stats', {
					message: getErrorMessage(error)
				});
			}
		}, 1500);
	}

	function stopRealtimeStatsMonitor() {
		if (realtimeStatsTimer) {
			window.clearInterval(realtimeStatsTimer);
			realtimeStatsTimer = 0;
		}

		realtimeStatsCheckCount = 0;
		lastOutboundAudioStats = null;
	}

	function startInputLevelCheck(label) {
		stopInputLevelCheck();

		inputLevelCheckLabel = label;
		inputLevelCheckStartedAt = performance.now();
		inputLevelCheckPeak = inputLevel;

		inputLevelCheckTimer = window.setInterval(() => {
			inputLevelCheckPeak = Math.max(inputLevelCheckPeak, inputLevel);

			if (performance.now() - inputLevelCheckStartedAt < 2500) {
				return;
			}

			reportInputLevelCheck(label);
			stopInputLevelCheck();
		}, 150);
	}

	function reportInputLevelCheck(label = inputLevelCheckLabel || 'Microphone input level') {
		if (!inputLevelCheckStartedAt) return;

		const peakPercent = Math.round(inputLevelCheckPeak * 100);
		addDebugEntry(peakPercent > 1 ? 'success' : 'warn', label, {
			peakPercent,
			currentPercent: Math.round(inputLevel * 100),
			elapsedMs: Math.round(performance.now() - inputLevelCheckStartedAt),
			audioContextState: audioContext?.state,
			trackStates: stream?.getAudioTracks().map((track) => ({
				enabled: track.enabled,
				label: track.label,
				readyState: track.readyState,
				muted: track.muted
			})),
			hint:
				peakPercent > 1
					? 'Browser microphone input is visible.'
					: 'No meaningful microphone level was detected during this check.'
		});
	}

	function stopInputLevelCheck() {
		if (inputLevelCheckTimer) {
			window.clearInterval(inputLevelCheckTimer);
			inputLevelCheckTimer = 0;
		}

		inputLevelCheckPeak = 0;
		inputLevelCheckStartedAt = 0;
		inputLevelCheckLabel = '';
	}

	function markRealtimeConnected() {
		if (realtimeState === 'connecting') {
			realtimeState = 'connected';
			realtimeMessage = '영어회화 세션이 연결되었습니다.';
			addDebugEntry('success', 'Realtime session connected', {
				dataChannelState: realtimeDataChannel?.readyState,
				connectionState: realtimePeerConnection?.connectionState
			});
		}
	}

	function handleRealtimeConnectionState() {
		const state = realtimePeerConnection?.connectionState;
		addDebugEntry(state === 'failed' || state === 'disconnected' ? 'error' : 'info', 'Peer connection state', {
			connectionState: state,
			iceConnectionState: realtimePeerConnection?.iceConnectionState,
			signalingState: realtimePeerConnection?.signalingState
		});

		if (state === 'connected') {
			markRealtimeConnected();
			return;
		}

		if (state === 'failed' || state === 'disconnected') {
			realtimeMessage = 'Realtime 연결이 끊어졌습니다.';
			realtimeState = 'error';
			stopRealtimeInternals();
			paintStaticWaveform(audioUrl ? 'ready' : 'idle');
		}
	}

	function handleRealtimeIceState() {
		const state = realtimePeerConnection?.iceConnectionState;
		addDebugEntry(state === 'failed' || state === 'disconnected' ? 'error' : 'info', 'ICE connection state', {
			iceConnectionState: state,
			connectionState: realtimePeerConnection?.connectionState
		});
	}

	function handleRealtimeSignalingState() {
		addDebugEntry('info', 'Signaling state', {
			signalingState: realtimePeerConnection?.signalingState
		});
	}

	function handleRealtimeIceGatheringState() {
		addDebugEntry('info', 'ICE gathering state', {
			iceGatheringState: realtimePeerConnection?.iceGatheringState
		});
	}

	function handleRemoteTrack(event) {
		const [remoteStream] = event.streams;
		addDebugEntry('success', 'Remote audio track received', {
			streamCount: event.streams.length,
			trackId: event.track?.id,
			trackKind: event.track?.kind,
			trackReadyState: event.track?.readyState
		});

		if (remoteAudio && remoteStream) {
			remoteAudio.srcObject = remoteStream;
			remoteAudio.play().catch(() => {});
		}
	}

	function handleRealtimeMessage(messageEvent) {
		let event;

		try {
			event = JSON.parse(messageEvent.data);
		} catch {
			return;
		}

		handleRealtimeEvent(event);
	}

	function handleRealtimeEvent(event) {
		if (
			event.type === 'error' ||
			event.type === 'session.created' ||
			event.type === 'session.updated' ||
			event.type === 'response.done' ||
			event.type === 'conversation.item.input_audio_transcription.completed'
		) {
			addDebugEntry(event.type === 'error' ? 'error' : 'event', `Realtime event: ${event.type}`, event);
		}

		if (event.type === 'error') {
			realtimeMessage = event.error?.message || 'Realtime 세션에서 오류가 발생했습니다.';
			realtimeState = 'error';
			return;
		}

		if (event.type === 'conversation.item.input_audio_transcription.delta') {
			userDraft += event.delta || '';
			return;
		}

		if (event.type === 'conversation.item.input_audio_transcription.completed') {
			addTranscriptItem('user', event.transcript || userDraft);
			userDraft = '';
			return;
		}

		if (event.type === 'response.audio_transcript.delta' || event.type === 'response.output_audio_transcript.delta') {
			assistantDraft += event.delta || '';
			return;
		}

		if (event.type === 'response.audio_transcript.done' || event.type === 'response.output_audio_transcript.done') {
			addTranscriptItem('assistant', event.transcript || assistantDraft);
			assistantDraft = '';
			return;
		}

		if (event.type === 'response.done') {
			assistantDraft = '';
		}
	}

	function handleRealtimeDataChannelClose() {
		addDebugEntry('info', 'Realtime data channel closed', {
			readyState: realtimeDataChannel?.readyState
		});
	}

	function addTranscriptItem(role, text) {
		const cleanText = text?.trim();

		if (!cleanText) return;

		transcriptItems = [
			...transcriptItems,
			{
				id: crypto.randomUUID(),
				role,
				text: cleanText,
				time: formatDateTime(new Date())
			}
		].slice(-10);
	}

	function toggleRealtimeMute() {
		if (!stream || !canMuteRealtime) return;

		const shouldMute = realtimeState !== 'muted';

		for (const track of stream.getAudioTracks()) {
			track.enabled = !shouldMute;
		}

		realtimeState = shouldMute ? 'muted' : 'connected';
		realtimeMessage = shouldMute ? '마이크 입력을 잠시 껐습니다.' : '마이크 입력을 다시 켰습니다.';
		addDebugEntry('info', shouldMute ? 'Microphone muted' : 'Microphone unmuted', {
			audioTracks: stream.getAudioTracks().map((track) => ({
				enabled: track.enabled,
				readyState: track.readyState
			}))
		});
	}

	function stopRealtimeSession() {
		addDebugEntry('info', 'Realtime session stop requested', {
			state: realtimeState,
			connectionState: realtimePeerConnection?.connectionState,
			dataChannelState: realtimeDataChannel?.readyState
		});
		stopRealtimeInternals();
		realtimeState = 'idle';
		realtimeMessage = '';
		userDraft = '';
		assistantDraft = '';
		paintStaticWaveform(audioUrl ? 'ready' : 'idle');
	}

	function stopRealtimeInternals() {
		stopRealtimeStatsMonitor();

		if (realtimeDataChannel) {
			realtimeDataChannel.removeEventListener('open', markRealtimeConnected);
			realtimeDataChannel.removeEventListener('message', handleRealtimeMessage);
			realtimeDataChannel.removeEventListener('close', handleRealtimeDataChannelClose);
			realtimeDataChannel.close();
		}

		realtimeDataChannel = undefined;

		if (realtimePeerConnection) {
			realtimePeerConnection.onconnectionstatechange = null;
			realtimePeerConnection.oniceconnectionstatechange = null;
			realtimePeerConnection.onsignalingstatechange = null;
			realtimePeerConnection.onicegatheringstatechange = null;
			realtimePeerConnection.ontrack = null;

			for (const sender of realtimePeerConnection.getSenders()) {
				sender.track?.stop();
			}

			realtimePeerConnection.close();
		}

		realtimePeerConnection = undefined;

		if (remoteAudio) {
			remoteAudio.pause();
			remoteAudio.srcObject = null;
		}

		stopLiveInput();
	}

	async function startRecording() {
		if (!hasMediaSupport) {
			errorMessage = '이 브라우저에서는 마이크 녹음을 지원하지 않습니다.';
			recordingState = 'error';
			return;
		}

		clearCapturedAudio();
		resetActiveRecorder();
		errorMessage = '';
		recordingState = 'requesting';

		try {
			stream = await requestMicrophoneStream(undefined, selectedAudioDeviceId);

			permissionState = 'granted';
			await loadAudioDevices();
			chunks = [];

			const mimeType = getSupportedMimeType();
			mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);

			mediaRecorder.ondataavailable = (event) => {
				if (event.data.size > 0) {
					chunks.push(event.data);
				}
			};

			mediaRecorder.onerror = (event) => {
				errorMessage = event.error?.message || '녹음 도중 문제가 발생했습니다.';
				recordingState = 'error';
				stopTimer();
				stopLiveInput();
			};

			mediaRecorder.onstop = saveRecording;

			await setupVisualizer(stream);
			elapsedBeforePause = 0;
			elapsedMs = 0;
			audioDurationMs = 0;
			sourceType = 'microphone';
			mediaRecorder.start(250);
			recordingState = 'recording';
			startTimer();
		} catch (error) {
			permissionState = 'blocked';
			errorMessage = describeMicrophoneError(error);
			recordingState = 'error';
			stopLiveInput();
		}
	}

	function pauseRecording() {
		if (mediaRecorder?.state !== 'recording') return;

		mediaRecorder.pause();
		recordingState = 'paused';
		stopTimer();
		elapsedBeforePause = elapsedMs;
	}

	function resumeRecording() {
		if (mediaRecorder?.state !== 'paused') return;

		mediaRecorder.resume();
		recordingState = 'recording';
		startTimer();
	}

	function stopRecording() {
		if (!mediaRecorder || mediaRecorder.state === 'inactive') return;

		recordingState = 'processing';
		stopTimer();
		mediaRecorder.stop();
		stopLiveInput();
	}

	function resetRecording() {
		resetActiveRecorder();
		clearCapturedAudio();
		errorMessage = '';
		elapsedMs = 0;
		elapsedBeforePause = 0;
		inputLevel = 0;
		sourceType = 'none';
		recordingState = 'idle';
		paintStaticWaveform('idle');
	}

	function saveRecording() {
		if (!chunks.length) {
			errorMessage = '저장할 수 있는 음성 데이터가 없습니다.';
			recordingState = 'error';
			return;
		}

		const recordedMimeType = mediaRecorder?.mimeType || 'audio/webm';
		const blob = new Blob(chunks, { type: recordedMimeType });
		clearCapturedAudio();

		audioBlob = blob;
		audioMimeType = recordedMimeType;
		audioUrl = URL.createObjectURL(blob);
		audioDurationMs = elapsedMs;
		audioFileName = '';
		savedAt = formatDateTime(new Date());
		sourceType = 'microphone';
		chunks = [];
		mediaRecorder = undefined;
		recordingState = 'ready';
		paintStaticWaveform('ready');
	}

	async function setupVisualizer(inputStream) {
		const AudioContextClass = window.AudioContext || window.webkitAudioContext;
		if (!AudioContextClass) return;

		audioContext = new AudioContextClass();
		analyser = audioContext.createAnalyser();
		analyser.fftSize = 2048;
		analyser.smoothingTimeConstant = 0.82;
		sourceNode = audioContext.createMediaStreamSource(inputStream);
		sourceNode.connect(analyser);

		if (audioContext.state === 'suspended') {
			await audioContext.resume();
		}

		drawLiveWaveform();
	}

	function drawLiveWaveform() {
		if (!analyser || !canvas) return;

		const context = canvas.getContext('2d');
		const buffer = new Float32Array(analyser.fftSize);

		const draw = () => {
			if (!analyser || !canvas) return;

			analyser.getFloatTimeDomainData(buffer);
			const { width, height } = prepareCanvas(context);
			const midpoint = height / 2;
			let total = 0;

			context.clearRect(0, 0, width, height);
			context.fillStyle = '#f8fafc';
			context.fillRect(0, 0, width, height);

			context.lineWidth = 3;
			context.strokeStyle = realtimeState === 'connected' || realtimeState === 'muted' ? '#0f766e' : '#2563eb';
			context.beginPath();

			for (let index = 0; index < buffer.length; index += 1) {
				const sample = buffer[index];
				const x = (index / (buffer.length - 1)) * width;
				const y = midpoint + sample * (height * 0.38);
				total += sample * sample;

				if (index === 0) {
					context.moveTo(x, y);
				} else {
					context.lineTo(x, y);
				}
			}

			context.stroke();

			context.strokeStyle = 'rgba(15, 23, 42, 0.12)';
			context.lineWidth = 1;
			context.beginPath();
			context.moveTo(0, midpoint);
			context.lineTo(width, midpoint);
			context.stroke();

			inputLevel = Math.min(1, Math.sqrt(total / buffer.length) * 2.8);
			animationFrame = requestAnimationFrame(draw);
		};

		draw();
	}

	function paintStaticWaveform(mode) {
		if (!canvas) return;

		const context = canvas.getContext('2d');
		const { width, height } = prepareCanvas(context);
		const midpoint = height / 2;
		const barCount = 56;
		const barWidth = Math.max(3, width / barCount / 2.4);
		const isReady = mode === 'ready';

		context.clearRect(0, 0, width, height);
		context.fillStyle = '#f8fafc';
		context.fillRect(0, 0, width, height);

		for (let index = 0; index < barCount; index += 1) {
			const x = (index / barCount) * width + barWidth;
			const wave = Math.sin(index * 0.62) * 0.5 + Math.sin(index * 0.17) * 0.5;
			const base = isReady ? 0.26 : 0.12;
			const heightFactor = base + Math.abs(wave) * (isReady ? 0.52 : 0.18);
			const barHeight = Math.max(10, height * heightFactor);

			context.fillStyle = isReady ? '#0f766e' : '#94a3b8';
			context.fillRect(x, midpoint - barHeight / 2, barWidth, barHeight);
		}

		context.strokeStyle = 'rgba(15, 23, 42, 0.12)';
		context.beginPath();
		context.moveTo(0, midpoint);
		context.lineTo(width, midpoint);
		context.stroke();
	}

	function prepareCanvas(context) {
		const rect = canvas.getBoundingClientRect();
		const pixelRatio = window.devicePixelRatio || 1;
		const width = rect.width || 720;
		const height = rect.height || 220;
		const targetWidth = Math.floor(width * pixelRatio);
		const targetHeight = Math.floor(height * pixelRatio);

		if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
			canvas.width = targetWidth;
			canvas.height = targetHeight;
		}

		context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
		return { width, height };
	}

	function handleFileChange(event) {
		const file = event.currentTarget.files?.[0];
		if (file) {
			loadAudioFile(file);
		}
	}

	function handleDragOver(event) {
		event.preventDefault();
		if (canUpload) {
			isDragging = true;
		}
	}

	function handleDragLeave() {
		isDragging = false;
	}

	function handleDrop(event) {
		event.preventDefault();
		isDragging = false;

		if (!canUpload) return;

		const file = [...event.dataTransfer.files].find((item) => isAudioFile(item));
		if (!file) {
			errorMessage = '오디오 파일만 입력할 수 있습니다.';
			recordingState = 'error';
			return;
		}

		loadAudioFile(file);
	}

	function handleUploadKeydown(event) {
		if (!canUpload) return;

		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			openFilePicker();
		}
	}

	function openFilePicker() {
		if (canUpload) {
			fileInput?.click();
		}
	}

	function downloadAudio() {
		if (!audioUrl) return;

		const link = document.createElement('a');
		link.href = audioUrl;
		link.download = downloadName;
		document.body.append(link);
		link.click();
		link.remove();
	}

	function loadAudioFile(file) {
		if (!isAudioFile(file)) {
			errorMessage = '오디오 파일만 입력할 수 있습니다.';
			recordingState = 'error';
			return;
		}

		resetActiveRecorder();
		clearCapturedAudio();
		errorMessage = '';
		elapsedMs = 0;
		elapsedBeforePause = 0;
		inputLevel = 0;
		audioBlob = file;
		audioFileName = file.name;
		audioMimeType = file.type || 'audio/*';
		audioUrl = URL.createObjectURL(file);
		audioDurationMs = 0;
		sourceType = 'file';
		savedAt = formatDateTime(new Date());
		recordingState = 'ready';
		paintStaticWaveform('ready');
	}

	function updateAudioDuration(event) {
		const duration = event.currentTarget.duration;
		if (Number.isFinite(duration)) {
			audioDurationMs = duration * 1000;
		}
	}

	function resetActiveRecorder() {
		stopTimer();

		if (mediaRecorder && mediaRecorder.state !== 'inactive') {
			mediaRecorder.onstop = null;
			mediaRecorder.stop();
		}

		mediaRecorder = undefined;
		chunks = [];
		stopLiveInput();
	}

	function stopLiveInput() {
		stopInputLevelCheck();

		if (animationFrame) {
			cancelAnimationFrame(animationFrame);
			animationFrame = 0;
		}

		sourceNode?.disconnect();
		sourceNode = undefined;
		analyser = undefined;

		if (stream) {
			for (const track of stream.getTracks()) {
				track.stop();
			}
		}
		stream = undefined;

		if (audioContext && audioContext.state !== 'closed') {
			audioContext.close().catch(() => {});
		}
		audioContext = undefined;
		inputLevel = 0;
	}

	function clearCapturedAudio() {
		if (audioUrl) {
			URL.revokeObjectURL(audioUrl);
		}

		audioUrl = '';
		audioBlob = null;
		audioFileName = '';
		audioMimeType = '';
		audioDurationMs = 0;
		savedAt = '';

		if (fileInput) {
			fileInput.value = '';
		}
	}

	function startTimer() {
		stopTimer();
		startedAt = Date.now();
		timerId = window.setInterval(() => {
			elapsedMs = elapsedBeforePause + Date.now() - startedAt;
		}, 150);
	}

	function stopTimer() {
		if (timerId) {
			clearInterval(timerId);
			timerId = 0;
		}
	}
</script>

<svelte:head>
	<title>실시간 영어회화 에이전트</title>
	<meta
		name="description"
		content="OpenAI Realtime API 기반 영어회화 음성 에이전트와 녹음 상태 확인 인터페이스"
	/>
</svelte:head>

<main class="page-shell">
	<section class="recorder-app" aria-labelledby="page-title">
		<PageHeader
			{stateClass}
			{statusLabel}
			{realtimeStateClass}
			{realtimeLabel}
			{user}
			{logoutStatus}
			{logoutMessage}
			{logout}
		/>

		<div class="workspace">
			<CapturePanel
				bind:canvas
				bind:fileInput
				bind:remoteAudio
				realtimeModel={REALTIME_MODEL}
				realtimeVoice={REALTIME_VOICE}
				{realtimeLabel}
				{realtimeStateClass}
				{elapsedLabel}
				{isRealtimeMuted}
				{canStartRealtime}
				{canMuteRealtime}
				{canStopRealtime}
				{canStart}
				{canPause}
				{canResume}
				{canStop}
				{canReset}
				{availableAudioDevices}
				{selectedAudioDeviceId}
				{inputPercent}
				{isDragging}
				{canUpload}
				{startRealtimeSession}
				{toggleRealtimeMute}
				{stopRealtimeSession}
				{startRecording}
				{pauseRecording}
				{resumeRecording}
				{stopRecording}
				{resetRecording}
				{handleAudioDeviceChange}
				{handleFileChange}
				{handleDragOver}
				{handleDragLeave}
				{handleDrop}
				{handleUploadKeydown}
				{openFilePicker}
			/>

			<StatusPanel
				{savedAt}
				{realtimeLabel}
				{statusLabel}
				{permissionLabel}
				{sourceLabel}
				{selectedAudioDeviceLabel}
				{durationLabel}
				{sizeLabel}
				{typeLabel}
				{errorMessage}
				{realtimeMessage}
				{realtimeState}
				{recordingState}
				{debugEntries}
				{transcriptItems}
				{assistantDraft}
				{userDraft}
				{audioUrl}
				{copyDebugEntries}
				{clearDebugEntries}
				{updateAudioDuration}
				{downloadAudio}
			/>
		</div>
	</section>
</main>
