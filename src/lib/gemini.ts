import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";

export class GeminiLiveClient {
  private ai: GoogleGenAI;
  private session: any = null;
  private audioContext: AudioContext | null = null;
  private nextStartTime: number = 0;
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  async connect(callbacks: {
    onOpen?: () => void;
    onMessage?: (message: LiveServerMessage) => void;
    onError?: (error: any) => void;
    onClose?: () => void;
    onToolCall?: (call: any) => void;
  }, config: any) {
    this.session = await this.ai.live.connect({
      model: "gemini-3.1-flash-live-preview",
      callbacks: {
        onopen: () => {
          this.audioContext = new AudioContext({ sampleRate: 24000 });
          this.nextStartTime = this.audioContext.currentTime;
          callbacks.onOpen?.();
        },
        onmessage: (message: LiveServerMessage) => {
          this.handleAudioOutput(message);
          if (message.toolCall) {
            callbacks.onToolCall?.(message.toolCall);
          }
          callbacks.onMessage?.(message);
        },
        onerror: callbacks.onError,
        onclose: callbacks.onClose,
      },
      config: {
        ...config,
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
        },
      },
    });
    return this.session;
  }

  async startRecording() {
    if (!this.audioContext) return;
    
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.source = this.audioContext.createMediaStreamSource(this.stream);
    
    // Create a processor to convert to 16kHz PCM
    this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);
    
    this.processor.onaudioprocess = (e) => {
      const inputData = e.inputBuffer.getChannelData(0);
      // Downsample from 24kHz to 16kHz (approximate) or just send 24kHz if model supports it
      // Actually, let's just send 24kHz and tell the model it's 24kHz
      const pcmData = new Int16Array(inputData.length);
      for (let i = 0; i < inputData.length; i++) {
        pcmData[i] = Math.max(-1, Math.min(1, inputData[i])) * 0x7FFF;
      }
      
      const uint8Array = new Uint8Array(pcmData.buffer);
      let binary = '';
      for (let i = 0; i < uint8Array.byteLength; i++) {
        binary += String.fromCharCode(uint8Array[i]);
      }
      const base64 = btoa(binary);
      this.sendAudio(base64, 24000);
    };

    this.source.connect(this.processor);
    this.processor.connect(this.audioContext.destination);
  }

  stopRecording() {
    this.processor?.disconnect();
    this.source?.disconnect();
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
  }

  sendToolResponse(toolResponse: any) {
    if (this.session) {
      this.session.sendToolResponse(toolResponse);
    }
  }

  private async handleAudioOutput(message: LiveServerMessage) {
    const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
    if (base64Audio && this.audioContext) {
      const binary = atob(base64Audio);
      const buffer = new Int16Array(binary.length / 2);
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] = (binary.charCodeAt(i * 2) | (binary.charCodeAt(i * 2 + 1) << 8));
      }

      const audioBuffer = this.audioContext.createBuffer(1, buffer.length, 24000);
      const channelData = audioBuffer.getChannelData(0);
      for (let i = 0; i < buffer.length; i++) {
        channelData[i] = buffer[i] / 32768;
      }

      const source = this.audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.audioContext.destination);
      
      const startTime = Math.max(this.nextStartTime, this.audioContext.currentTime);
      source.start(startTime);
      this.nextStartTime = startTime + audioBuffer.duration;
    }

    if (message.serverContent?.interrupted && this.audioContext) {
      // Clear queue on interruption
      this.nextStartTime = this.audioContext.currentTime;
    }
  }

  sendAudio(base64Data: string, rate: number = 16000) {
    if (this.session) {
      this.session.sendRealtimeInput({
        audio: { data: base64Data, mimeType: `audio/pcm;rate=${rate}` }
      });
    }
  }

  sendText(text: string) {
    if (this.session) {
      this.session.sendRealtimeInput({ text });
    }
  }

  close() {
    this.stopRecording();
    if (this.session) {
      this.session.close();
    }
    if (this.audioContext) {
      this.audioContext.close();
    }
  }
}
