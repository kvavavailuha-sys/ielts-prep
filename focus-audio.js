const focusTracks = [
  { id: "pages", title: "Тихие страницы", detail: "Мягкое пианино", icon: "♩", style: "piano" },
  { id: "window", title: "Ночное окно", detail: "Lo-fi с лёгким ритмом", icon: "♫", style: "lofi" },
  { id: "rain", title: "После дождя", detail: "Спокойный эмбиент", icon: "☂", style: "ambient" },
  { id: "white", title: "Белый шум", detail: "Ровное шипение", icon: "≋", noise: "white" },
  { id: "pink", title: "Розовый шум", detail: "Более мягкий спектр", icon: "≋", noise: "pink" },
  { id: "brown", title: "Коричневый шум", detail: "Глубокий низкий фон", icon: "≋", noise: "brown" }
];

const createFocusBuffer = (() => {
  const rate = 24000;
  const tau = 2 * Math.PI;
  const arrangements = {
    piano: {
      bpm: 70,
      chords: [[41, 57, 60, 64, 67], [45, 57, 60, 64, 71], [40, 55, 59, 62, 66], [43, 55, 60, 62, 69]],
      notes: [[0, 1], [0.75, 2], [1.5, 4], [2.25, 3], [3.25, 2], [4.5, 1], [5.25, 3], [6.5, 4]]
    },
    lofi: {
      bpm: 82,
      chords: [[38, 57, 60, 64, 65], [43, 53, 57, 59, 64], [36, 55, 59, 62, 64], [45, 55, 59, 61, 64]],
      notes: [[0.5, 3], [1.85, 4], [2.75, 1], [4, 2], [5.55, 4], [6.5, 3], [7.25, 2]]
    },
    ambient: {
      bpm: 57,
      chords: [[40, 55, 59, 62, 66], [48, 55, 59, 62, 64], [43, 57, 59, 62, 66], [45, 55, 57, 60, 64]],
      notes: [[1.25, 4], [4.75, 2], [6.25, 3]]
    }
  };

  function normalise(channels, targetRms) {
    let peak = 0;
    let energy = 0;
    for (const channel of channels) {
      for (const sample of channel) {
        peak = Math.max(peak, Math.abs(sample));
        energy += sample * sample;
      }
    }
    const rms = Math.sqrt(energy / (channels.length * channels[0].length));
    const gain = Math.min(targetRms / rms, 0.48 / peak);
    for (const channel of channels) {
      for (let index = 0; index < channel.length; index++) channel[index] *= gain;
    }
  }

  function fillNoise(channel, kind) {
    const fadeLength = Math.floor(rate * 0.04);
    const raw = new Float32Array(channel.length + fadeLength);
    let low = 0;
    let middle = 0;
    let high = 0;
    let drift = 0;
    for (let index = 0; index < raw.length; index++) {
      const white = Math.random() * 2 - 1;
      if (kind === "pink") {
        low = 0.99765 * low + white * 0.099046;
        middle = 0.963 * middle + white * 0.2965164;
        high = 0.57 * high + white * 1.0526913;
        raw[index] = low + middle + high + white * 0.1848;
      } else if (kind === "brown") {
        drift = 0.997 * drift + white * 0.028;
        raw[index] = drift;
      } else {
        raw[index] = white;
      }
    }
    let sum = 0;
    for (let index = 0; index < channel.length; index++) {
      const blend = Math.min(1, index / fadeLength);
      const sample = index < fadeLength ? raw[index] * blend + raw[channel.length + index] * (1 - blend) : raw[index];
      channel[index] = sample;
      sum += sample;
    }
    const mean = sum / channel.length;
    for (let index = 0; index < channel.length; index++) channel[index] -= mean;
  }

  function addNote(channels, at, pitch, duration, volume, pan, voice) {
    const start = Math.round(at * rate);
    const size = channels[0].length;
    const omega = tau * 440 * 2 ** ((pitch - 69) / 12);
    const attack = voice === "pad" ? 0.65 : voice === "bass" ? 0.05 : 0.026;
    const release = voice === "pad" ? 1.35 : 0.19;
    const [left, right] = [Math.sqrt((1 - pan) / 2), Math.sqrt((1 + pan) / 2)];
    const echo = Math.round((voice === "pad" ? 0.24 : 0.32) * rate);
    const echoGain = voice === "bass" ? 0 : 0.13;
    for (let i = 0; i < duration * rate; i++) {
      const t = i / rate;
      const phase = omega * t;
      const shape = Math.min(t / attack, 1, (duration - t) / release);
      let timbre;
      if (voice === "pad") {
        timbre = 0.65 * Math.sin(phase) + 0.21 * Math.sin(1.003 * phase) + 0.14 * Math.sin(2 * phase);
      } else if (voice === "electric") {
        timbre = Math.sin(phase + 0.42 * Math.exp(-1.4 * t) * Math.sin(2 * phase)) * Math.exp(-1.5 * t);
      } else if (voice === "bass") {
        timbre = (Math.sin(phase) + 0.13 * Math.sin(2 * phase)) * Math.exp(-0.6 * t);
      } else {
        timbre = (Math.sin(phase) + 0.24 * Math.sin(2.003 * phase) + 0.09 * Math.sin(2.994 * phase)) * Math.exp(-1.9 * t);
      }
      const signal = volume * shape * timbre;
      channels[0][(start + i) % size] += signal * left;
      channels[1][(start + i) % size] += signal * right;
      if (echoGain) {
        channels[0][(start + i + echo) % size] += signal * right * echoGain;
        channels[1][(start + i + echo + 1800) % size] += signal * left * echoGain;
      }
    }
  }

  function addBeat(channels, at, kick) {
    const start = Math.round(at * rate);
    const duration = kick ? 0.24 : 0.12;
    let previous = 0;
    for (let i = 0; i < duration * rate; i++) {
      const t = i / rate;
      const white = Math.random() * 2 - 1;
      const tone = kick ? Math.sin(tau * (49 * t + 1.35 * (1 - Math.exp(-28 * t)))) : (white - previous) * 0.5;
      previous = white;
      const shape = Math.min(t / 0.012, 1, (duration - t) / 0.025) * Math.exp(-t * (kick ? 18 : 26));
      const index = (start + i) % channels[0].length;
      channels[0][index] += tone * shape * (kick ? 0.12 : 0.035);
      channels[1][index] += tone * shape * (kick ? 0.12 : 0.024);
    }
  }

  function fillArrangement(channels, style, harmony, beat) {
    const ambient = style === "ambient";
    const lofi = style === "lofi";
    harmony.chords.forEach(([root, ...chord], measure) => {
      const start = measure * 8 * beat;
      addNote(channels, start, root, ambient ? 8.3 * beat : 2.5 * beat, ambient ? 0.036 : 0.12, 0, ambient ? "pad" : "bass");
      if (!ambient) addNote(channels, start + 4 * beat, root + (lofi ? 12 : 7), 2.2 * beat, 0.095, 0, "bass");
      chord.forEach((pitch, index) => {
        const pan = -0.53 + index * 0.35;
        if (ambient) {
          addNote(channels, start + index * 0.16, pitch, 8.6 * beat, 0.045, pan, "pad");
        } else if (lofi) {
          addNote(channels, start + 0.02 * index, pitch, 2.15 * beat, 0.078, pan, "electric");
          addNote(channels, start + 3.5 * beat, pitch, 1.6 * beat, 0.053, pan, "electric");
        }
      });
      for (const [offset, note] of harmony.notes) {
        const pitch = chord[note - 1] + (ambient || (measure % 2 && note === 4) ? 12 : 0);
        addNote(channels, start + offset * beat, pitch, ambient ? 3.2 : 1.95, ambient ? 0.07 : 0.145,
          note % 2 ? -0.28 : 0.33, lofi ? "electric" : "piano");
      }
      if (lofi) {
        for (const offset of [0, 2.75, 4, 6.5]) addBeat(channels, start + offset * beat, true);
        for (const offset of [0.55, 1, 1.55, 2.55, 3, 4.55, 5, 5.55, 6.55, 7]) addBeat(channels, start + offset * beat, false);
      }
    });
  }

  return (context, track) => {
    const harmony = arrangements[track.style];
    const beat = harmony ? 60 / harmony.bpm : 0;
    const frames = Math.round(rate * (track.noise ? 14 : 32 * beat));
    const buffer = context.createBuffer(2, frames, rate);
    const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
    if (track.noise) {
      channels.forEach(channel => fillNoise(channel, track.noise));
    } else {
      fillArrangement(channels, track.style, harmony, beat);
    }
    normalise(channels, track.noise ? 0.075 : 0.12);
    return buffer;
  };
})();
