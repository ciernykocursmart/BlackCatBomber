// Black Cat Bomber - Web Audio API Sound Synthesizer

let audioCtx = null;
let isSoundEnabled = true;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
}

// 1. Synthesize a powerful retro/arcade explosion rumble
function playExplosion() {
    if (!isSoundEnabled) return;
    initAudio();
    if (!audioCtx) return;

    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    const now = audioCtx.currentTime;

    // A. Main Rumble - Low Frequency pitch drop
    const osc = audioCtx.createOscillator();
    const gainOsc = audioCtx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.linearRampToValueAtTime(10, now + 0.5);
    
    gainOsc.gain.setValueAtTime(0.3, now);
    gainOsc.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    
    osc.connect(gainOsc);
    gainOsc.connect(audioCtx.destination);
    
    osc.start(now);
    osc.stop(now + 0.5);

    // B. Noise Burst - simulates fire/hiss of blast
    const bufferSize = audioCtx.sampleRate * 0.45;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    
    const noiseNode = audioCtx.createBufferSource();
    noiseNode.buffer = buffer;
    
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800, now);
    filter.frequency.exponentialRampToValueAtTime(80, now + 0.45);
    
    const gainNoise = audioCtx.createGain();
    gainNoise.gain.setValueAtTime(0.4, now);
    gainNoise.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    
    noiseNode.connect(filter);
    filter.connect(gainNoise);
    gainNoise.connect(audioCtx.destination);
    
    noiseNode.start(now);
    noiseNode.stop(now + 0.45);
}

// 2. Synthesize a happy, pitch-ramped kitten meow
function playMeow() {
    if (!isSoundEnabled) return;
    initAudio();
    if (!audioCtx) return;

    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(450, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.14);
    osc.frequency.linearRampToValueAtTime(560, now + 0.35);
    
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    
    osc.start(now);
    osc.stop(now + 0.36);
}

// 3. Synthesize a cat hiss/scratch when damage is taken
function playHiss() {
    if (!isSoundEnabled) return;
    initAudio();
    if (!audioCtx) return;

    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    
    const bufferSize = audioCtx.sampleRate * 0.35;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    
    const noiseNode = audioCtx.createBufferSource();
    noiseNode.buffer = buffer;
    
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3200, now);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 0.35);
    filter.Q.value = 1.0;
    
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    
    noiseNode.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    
    noiseNode.start(now);
    noiseNode.stop(now + 0.35);
}

// 4. Synthesize a sparkling arpeggio for item collections
function playItemCollect() {
    if (!isSoundEnabled) return;
    initAudio();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6 (major arpeggio)
    
    notes.forEach((freq, index) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + (index * 0.08));
        
        gain.gain.setValueAtTime(0.12, now + (index * 0.08));
        gain.gain.linearRampToValueAtTime(0.001, now + (index * 0.08) + 0.15);
        
        osc.start(now + (index * 0.08));
        osc.stop(now + (index * 0.08) + 0.15);
    });
}

// 5. Synthesize a simple clicking interface sound
function playClick() {
    if (!isSoundEnabled) return;
    initAudio();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, now);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.linearRampToValueAtTime(0.001, now + 0.03);
    
    osc.start(now);
    osc.stop(now + 0.03);
}

// 6. Synthesize a fuse burning/crackling sound
function playFuseBurn() {
    if (!isSoundEnabled) return;
    initAudio();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    // Very short high pitched clicking noise
    osc.type = 'square';
    osc.frequency.setValueAtTime(4000, now);
    gain.gain.setValueAtTime(0.015, now);
    gain.gain.linearRampToValueAtTime(0.001, now + 0.015);
    
    osc.start(now);
    osc.stop(now + 0.015);
}
