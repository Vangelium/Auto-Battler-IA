export class AudioEcology {
  private static ctx: AudioContext | null = null;
  private static masterGain: GainNode | null = null;
  
  // Continuous Ambience
  private static hiveOsc1: OscillatorNode | null = null;
  private static hiveOsc2: OscillatorNode | null = null;
  private static hiveGain: GainNode | null = null;

  private static traumaNoise: AudioBufferSourceNode | null = null;
  private static traumaGain: GainNode | null = null;
  
  private static parasiteOsc: OscillatorNode | null = null;
  private static parasiteGain: GainNode | null = null;

  private static berserkOsc: OscillatorNode | null = null;
  private static berserkGain: GainNode | null = null;

  private static initialized = false;
  private static enabled = true;

  static init() {
    if (this.initialized || !this.enabled) return;
    try {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.3; // Master volume
      this.masterGain.connect(this.ctx.destination);

      const ctx = this.ctx;

      // 1. Hive Resonance (Harmonic Sine waves - calm, slightly pulsing)
      this.hiveOsc1 = ctx.createOscillator();
      this.hiveOsc2 = ctx.createOscillator();
      this.hiveOsc1.type = 'sine';
      this.hiveOsc2.type = 'triangle';
      this.hiveOsc1.frequency.value = 55; // Deep A
      this.hiveOsc2.frequency.value = 110; 
      
      this.hiveGain = ctx.createGain();
      this.hiveGain.gain.value = 0; // Starts silent
      
      this.hiveOsc1.connect(this.hiveGain);
      this.hiveOsc2.connect(this.hiveGain);
      this.hiveGain.connect(this.masterGain);
      
      this.hiveOsc1.start();
      this.hiveOsc2.start();

      // 2. Trauma Noise (Static / Glitch / Tearing)
      const bufferSize = ctx.sampleRate * 2; // 2 seconds of noise
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        // Less harsh industrial noise
        output[i] = (Math.random() * 2 - 1) * 0.2; // Softened
      }
      this.traumaNoise = ctx.createBufferSource();
      this.traumaNoise.buffer = noiseBuffer;
      this.traumaNoise.loop = true;
      
      // Filter for the noise to make it less ear-piercing default
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 2000;
      noiseFilter.Q.value = 0.5;
      
      this.traumaGain = ctx.createGain();
      this.traumaGain.gain.value = 0;
      
      this.traumaNoise.connect(noiseFilter);
      noiseFilter.connect(this.traumaGain);
      this.traumaGain.connect(this.masterGain);
      
      this.traumaNoise.start();
      
      // 3. Parasite/Infection Sub-frequency (Wet, pulsing, dissonant)
      this.parasiteOsc = ctx.createOscillator();
      this.parasiteOsc.type = 'sawtooth';
      this.parasiteOsc.frequency.value = 35;
      
      const parasiteFilter = ctx.createBiquadFilter();
      parasiteFilter.type = 'lowpass';
      parasiteFilter.frequency.value = 150;
      
      this.parasiteGain = ctx.createGain();
      this.parasiteGain.gain.value = 0;
      
      this.parasiteOsc.connect(parasiteFilter);
      parasiteFilter.connect(this.parasiteGain);
      this.parasiteGain.connect(this.masterGain);
      
      this.parasiteOsc.start();

      // 4. Berserk/Aggression Heartbeat (Low, heavy throb)
      this.berserkOsc = ctx.createOscillator();
      this.berserkOsc.type = 'sawtooth';
      this.berserkOsc.frequency.value = 5; // Very slow LFO basically
      
      const berserkFilter = ctx.createBiquadFilter();
      berserkFilter.type = 'lowpass';
      berserkFilter.frequency.value = 80; // Only deepest bass
      
      this.berserkGain = ctx.createGain();
      this.berserkGain.gain.value = 0;
      
      this.berserkOsc.connect(berserkFilter);
      berserkFilter.connect(this.berserkGain);
      this.berserkGain.connect(this.masterGain);
      
      this.berserkOsc.start();

      this.initialized = true;
      console.log('AudioEcology initialized');
    } catch (e) {
      console.warn('Web Audio API not supported', e);
      this.enabled = false;
    }
  }

  static resume() {
     if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
     }
  }

  private static isMuted = false;

  static toggleMute() {
     if (!this.masterGain) return false;
     const t = this.ctx!.currentTime;
     
     this.isMuted = !this.isMuted;
     if (this.isMuted) {
         this.masterGain.gain.setTargetAtTime(0.001, t, 0.1);
     } else {
         this.masterGain.gain.setTargetAtTime(0.3, t, 0.1);
     }
     return this.isMuted;
  }

  static updateEcology(units: any[]) {
    if (!this.initialized || !this.ctx || !this.hiveGain || !this.traumaGain || !this.parasiteGain) return;

    let totalHive = 0;
    let totalTrauma = 0;
    let totalParasite = 0;
    let totalBerserk = 0;
    let activeCount = 0;

    units.forEach(u => {
       if (u.currentHealth > 0) {
          activeCount++;
          if ((u.hiveCompatibility || 0) > 0.5 || (u.resonanceScore || 0) > 0) totalHive++;
          totalTrauma += (u.trauma || 0);
          if (u.cognitiveSignature === 'PARASITE' || (u.currentEntropy || 0) > 0.4) totalParasite++;
          if (u.cognitiveSignature === 'BERSERK' || u.aggressiveness > 0.7) totalBerserk++;
       }
    });

    const t = this.ctx.currentTime;
    
    if (activeCount === 0) {
       this.hiveGain.gain.setTargetAtTime(0, t, 1.0);
       this.traumaGain.gain.setTargetAtTime(0, t, 1.0);
       this.parasiteGain.gain.setTargetAtTime(0, t, 1.0);
       if (this.berserkGain) this.berserkGain.gain.setTargetAtTime(0, t, 1.0);
       return;
    }

    // 1. Hive Gain - increases with hive presence (smooth volume)
    const hiveTarget = (totalHive / activeCount) * 0.15;
    this.hiveGain.gain.setTargetAtTime(hiveTarget, t, 2.0); 

    // Hive frequency breathes based on time & unit count
    if (this.hiveOsc1 && this.hiveOsc2) {
       const baseFreq = 50 + (activeCount * 0.2);
       const breath = Math.sin(Date.now() / 2000) * 1.5;
       this.hiveOsc1.frequency.setTargetAtTime(baseFreq + breath, t, 0.5);
       this.hiveOsc2.frequency.setTargetAtTime((baseFreq + breath) * 1.5, t, 0.5);
    }

    // 2. Trauma Gain - static glitch noise
    const avgTrauma = (totalTrauma / activeCount);
    // Exponential curve so it only gets loud when very traumatized
    const traumaVolume = Math.min(0.04, Math.pow(avgTrauma, 1.2) * 0.01); 
    this.traumaGain.gain.setTargetAtTime(traumaVolume, t, 0.1); // Fast reaction

    // 3. Parasite Gain - dissonant bass
    const avgParasite = (totalParasite / activeCount);
    const parasiteVolume = avgParasite * 0.2;
    this.parasiteGain.gain.setTargetAtTime(parasiteVolume, t, 1.0);
    
    // Parasite wobble
    if (this.parasiteOsc) {
       const wobble = Math.sin(Date.now() / 150) * 5;
       this.parasiteOsc.frequency.setTargetAtTime(35 + wobble, t, 0.1);
    }

    // 4. Berserk Gain - Heavy rhythmic pulsing
    if (this.berserkGain && this.berserkOsc) {
       const avgBerserk = (totalBerserk / activeCount);
       const berserkVol = avgBerserk * 0.3; // Quite loud bass
       this.berserkGain.gain.setTargetAtTime(berserkVol, t, 2.0);
       
       // Faster heart rate when more berserkers
       const pulseFreq = 2 + (avgBerserk * 8); // 2Hz to 10Hz
       this.berserkOsc.frequency.setTargetAtTime(pulseFreq, t, 1.0);
    }
  }

  // Localized events!
  // Weapons shouldn't go PEW PEW. They should be biomechanical clicks/pops.

  static playShoot(weaponType: string, aggressiveness: number, trauma: number = 0) {
      if (!this.ctx || !this.masterGain || this.isMuted) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.connect(gain);
      gain.connect(this.masterGain);

      // Distort slightly if shooter is traumatized
      const detune = trauma * 800 * (Math.random() - 0.5);
      
      if (weaponType === 'plasma') {
        // Deep biological thwomp
        osc.type = 'sine';
        osc.frequency.setValueAtTime(120 + detune, t);
        osc.frequency.exponentialRampToValueAtTime(30, t + 0.08);
        gain.gain.setValueAtTime(0.08 * (0.5 + aggressiveness), t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.08);
        osc.start(t);
        osc.stop(t + 0.08);
      } else if (weaponType === 'gauss') {
        // High pitched insect sting / electric snap
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(600 + detune, t);
        osc.frequency.exponentialRampToValueAtTime(100, t + 0.04);
        gain.gain.setValueAtTime(0.04 * (0.5 + aggressiveness), t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.04);
        osc.start(t);
        osc.stop(t + 0.04);
      } else {
        // Blaster: Quick nervous click
        osc.type = 'square';
        osc.frequency.setValueAtTime(300 + detune, t);
        osc.frequency.exponentialRampToValueAtTime(50, t + 0.03);
        
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 1000 - (aggressiveness * 500); 
        osc.disconnect();
        osc.connect(filter);
        filter.connect(gain);

        gain.gain.setValueAtTime(0.02 * (0.5 + aggressiveness), t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
        
        osc.start(t);
        osc.stop(t + 0.03);
      }
  }

  static playImpact(isResonant: boolean, trauma: number = 0) {
      if (!this.ctx || !this.masterGain || this.isMuted) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      
      if (isResonant) {
          // Glassy, harmonic impact for hive/resonant structures "chime"
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(400 + (Math.random()*200), t);
          osc.frequency.exponentialRampToValueAtTime(800, t + 0.05);
          gain.gain.setValueAtTime(0.03, t);
          gain.gain.exponentialRampToValueAtTime(0.01, t + 0.1);
          osc.connect(gain);
          gain.connect(this.masterGain);
          osc.start(t);
          osc.stop(t + 0.1);
      } else {
          // Dull biological thud for normal impact
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(80, t);
          osc.frequency.exponentialRampToValueAtTime(20, t + 0.08);
          
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 300 + (trauma * 500); // more high freqs if traumatized

          gain.gain.setValueAtTime(0.04, t);
          gain.gain.exponentialRampToValueAtTime(0.01, t + 0.08);
          
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(this.masterGain);
          
          osc.start(t);
          osc.stop(t + 0.08);
      }
  }

  static playDeath(traumaLevel: number, isResonant: boolean) {
      if (!this.ctx || !this.masterGain || this.isMuted) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = isResonant ? 'triangle' : 'sawtooth';
      
      if (isResonant) {
          // A structural collapse sound
          osc.frequency.setValueAtTime(200, t);
          osc.frequency.linearRampToValueAtTime(50, t + 0.3);
      } else {
          // A biological groan
          osc.frequency.setValueAtTime(80, t);
          osc.frequency.linearRampToValueAtTime(10 + Math.random()*20, t + 0.2);
      }
      
      // If traumatized, add some glitchy modulation
      if (traumaLevel > 0.4) {
         osc.frequency.setValueAtTime(100 + Math.random()*300, t + 0.05);
         osc.frequency.setValueAtTime(50 + Math.random()*100, t + 0.1);
      }

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(400, t);
      filter.frequency.linearRampToValueAtTime(50, t + 0.3);

      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.3);
      
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      
      osc.start(t);
      osc.stop(t + 0.3);
  }
}
