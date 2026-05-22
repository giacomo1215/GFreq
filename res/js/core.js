let audioCtx;
let masterGain;
let panner;
let isPlaying = false;

const tracks = []; 
let currentChordType = "Major"; 
const pressedKeys = new Set(); 

const toggleBtn = document.getElementById('toggleBtn');
const panSlider = document.getElementById('panSlider');
const tracksContainer = document.getElementById('tracksContainer');
const addTrackBtn = document.getElementById('addTrackBtn');
const presetSelect = document.getElementById('presetSelect');
const rootFreqInput = document.getElementById('rootFreq');
const holdCheckbox = document.getElementById('holdCheckbox');

holdCheckbox.addEventListener('change', () => updateMasterVolume());

function initAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  
  masterGain = audioCtx.createGain();
  panner = audioCtx.createStereoPanner();
  masterGain.gain.value = 0; 
  masterGain.connect(panner);
  panner.connect(audioCtx.destination);
  
  panner.pan.value = panSlider.value;
  panSlider.addEventListener('input', (e) => {
    panner.pan.setTargetAtTime(parseFloat(e.target.value), audioCtx.currentTime, 0.01);
  });
}

function startEngine() {
  if (isPlaying) return;
  initAudio();
  tracks.forEach(track => startTrackAudio(track));
  
  toggleBtn.innerHTML = 'Stop Audio <small>[SPACE]</small>';
  toggleBtn.classList.add('playing'); // Triggers Red Glow
  isPlaying = true;
  updateMasterVolume();
}

function stopEngine() {
  if (!isPlaying) return;
  tracks.forEach(track => {
    if (track.osc) {
      track.osc.stop();
      track.osc.disconnect();
      track.gainNode.disconnect();
      track.osc = null;
      track.gainNode = null;
    }
  });
  
  toggleBtn.innerHTML = 'Start Audio <small>[SPACE]</small>';
  toggleBtn.classList.remove('playing'); // Removes Red Glow
  isPlaying = false;
}

toggleBtn.addEventListener('click', () => {
  if (isPlaying) stopEngine();
  else startEngine();
});

function updateMasterVolume() {
  if (!masterGain) return;
  const safeVolume = (1.0 / Math.max(1, tracks.length)) * 0.8;
  masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
  
  if (holdCheckbox.checked || pressedKeys.size > 0) {
    masterGain.gain.setTargetAtTime(safeVolume, audioCtx.currentTime, 0.01); 
  } else {
    masterGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05); 
  }
}

function startTrackAudio(track) {
  track.gainNode = audioCtx.createGain();
  track.gainNode.gain.value = track.isExcluded ? 0 : 1;
  track.gainNode.connect(masterGain);

  track.osc = audioCtx.createOscillator();
  track.osc.type = track.waveType;
  track.osc.frequency.value = track.freq;
  track.osc.connect(track.gainNode);
  track.osc.start();
}

function createTrack(initialFreq = 440) {
  const trackObj = {
    freq: initialFreq, waveType: 'sine', isExcluded: false, 
    osc: null, gainNode: null, updateFreq: null 
  };

  const trackDiv = document.createElement('div');
  trackDiv.className = 'track';

  const excludeBtn = document.createElement('button');
  excludeBtn.textContent = 'Active'; 
  excludeBtn.className = 'btn-active';

  const waveSelect = document.createElement('select');
  const instruments = [
    { val: 'sine', text: 'Sine (Pure)' },
    { val: 'triangle', text: 'Triangle (Pad)' },
    { val: 'square', text: 'Square (Retro)' },
    { val: 'sawtooth', text: 'Sawtooth (Brass)' }
  ];
  instruments.forEach(inst => {
    const opt = document.createElement('option');
    opt.value = inst.val; opt.textContent = inst.text;
    waveSelect.appendChild(opt);
  });

  waveSelect.addEventListener('change', (e) => {
    trackObj.waveType = e.target.value;
    if (trackObj.osc) trackObj.osc.type = trackObj.waveType;
  });

  const sliderWrap = document.createElement('div');
  sliderWrap.className = 'track-slider-wrap';
  const slider = document.createElement('input');
  slider.type = 'range'; slider.min = 20; slider.max = 2000; slider.step = 0.1; slider.value = initialFreq;
  sliderWrap.appendChild(slider);

  const stepper = document.createElement('input');
  stepper.type = 'number'; stepper.min = 20; stepper.max = 2000; stepper.step = 0.1; stepper.value = initialFreq;

  trackObj.updateFreq = (newFreq) => {
    trackObj.freq = parseFloat(newFreq);
    slider.value = trackObj.freq;
    stepper.value = trackObj.freq;
    if (isPlaying && trackObj.osc) {
      trackObj.osc.frequency.setTargetAtTime(trackObj.freq, audioCtx.currentTime, 0.01);
    }
  };

  slider.addEventListener('input', (e) => trackObj.updateFreq(e.target.value));
  stepper.addEventListener('input', (e) => trackObj.updateFreq(e.target.value));

  excludeBtn.addEventListener('click', () => {
    trackObj.isExcluded = !trackObj.isExcluded;
    if (trackObj.isExcluded) {
      excludeBtn.textContent = 'Muted'; 
      excludeBtn.className = 'btn-exclude';
      if (trackObj.gainNode) trackObj.gainNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.01);
    } else {
      excludeBtn.textContent = 'Active'; 
      excludeBtn.className = 'btn-active';
      if (trackObj.gainNode) trackObj.gainNode.gain.setTargetAtTime(1, audioCtx.currentTime, 0.01);
    }
  });

  trackDiv.append(excludeBtn, waveSelect, sliderWrap, stepper, document.createTextNode('Hz'));
  tracksContainer.appendChild(trackDiv);
  tracks.push(trackObj);

  if (isPlaying && audioCtx) {
    startTrackAudio(trackObj);
    updateMasterVolume();
  }
}

addTrackBtn.addEventListener('click', () => createTrack());

// --- ROOT NOTES & EXTENDED CHORD PRESETS ---
const presetArea = document.getElementById('presetArea');

const baseNotes = {
  "C": 261.63, "C#": 277.18, "D": 293.66, "D#": 311.13, "E": 329.63,
  "F": 349.23, "F#": 369.99, "G": 392.00, "G#": 415.30, "A": 440.00,
  "A#": 466.16, "B": 493.88
};

const chordIntervals = {
  "Major": [0, 4, 7], "Minor": [0, 3, 7], "Diminished": [0, 3, 6],
  "Augmented": [0, 4, 8], "Sus 2": [0, 2, 7], "Sus 4": [0, 5, 7],
  "Major 7th": [0, 4, 7, 11], "Minor 7th": [0, 3, 7, 10], "Dominant 7th": [0, 4, 7, 10],
  "Diminished 7th": [0, 3, 6, 9], "Half-Dim 7th": [0, 3, 6, 10], "Add 9": [0, 4, 7, 14],
  "Power Chord": [0, 7, 12]
};

const keyMapNotes = {
  'a': 'C', 'w': 'C#', 's': 'D', 'e': 'D#', 'd': 'E',
  'f': 'F', 't': 'F#', 'g': 'G', 'y': 'G#', 'h': 'A',
  'u': 'A#', 'j': 'B'
};

const keyMapChords = {
  '1': 'Major', '2': 'Minor', '3': 'Major 7th',
  '4': 'Minor 7th', '5': 'Power Chord'
};

const noteButtonsDOM = {};
const chordButtonsDOM = {};

// Root Notes
const noteLabel = document.createElement('h4');
noteLabel.innerHTML = "Root Note <small>(Keyboard A-J & W-U)</small>:";
noteLabel.style.marginBottom = "8px";
presetArea.appendChild(noteLabel);

const noteContainer = document.createElement('div');
noteContainer.style.display = 'flex'; noteContainer.style.flexWrap = 'wrap';
noteContainer.style.gap = '8px'; noteContainer.style.marginBottom = '20px';

let activeNoteBtn = null;
const getKeyForNote = (note) => Object.keys(keyMapNotes).find(k => keyMapNotes[k] === note) || '';

Object.entries(baseNotes).forEach(([noteName, freq]) => {
  const btn = document.createElement('button');
  const hotkey = getKeyForNote(noteName).toUpperCase();
  
  btn.innerHTML = `${noteName} <br><small style="color:#777; font-size:9px;">[${hotkey}]</small>`;
  btn.style.flexGrow = '1';
  
  if (noteName === "A") {
    btn.classList.add('active-note');
    activeNoteBtn = btn;
  }

  btn.addEventListener('mousedown', (e) => {
    e.preventDefault(); // Prevent text selection on rapid clicks
    pressedKeys.add(noteName);
    startEngine();
    triggerNoteChange(noteName, freq);
  });
  
  btn.addEventListener('mouseup', () => { pressedKeys.delete(noteName); updateMasterVolume(); });
  btn.addEventListener('mouseleave', () => { pressedKeys.delete(noteName); updateMasterVolume(); });
  // Support mobile touch
  btn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    pressedKeys.add(noteName); startEngine(); triggerNoteChange(noteName, freq);
  });
  btn.addEventListener('touchend', () => { pressedKeys.delete(noteName); updateMasterVolume(); });
  
  noteButtonsDOM[noteName] = btn;
  noteContainer.appendChild(btn);
});
presetArea.appendChild(noteContainer);

// Chord Shapes
const chordLabel = document.createElement('h4');
chordLabel.innerHTML = "Chord Shape <small>(Keys 1-5)</small>:";
chordLabel.style.marginBottom = "8px";
presetArea.appendChild(chordLabel);

const chordBtnContainer = document.createElement('div');
chordBtnContainer.style.display = 'flex'; chordBtnContainer.style.flexWrap = 'wrap';
chordBtnContainer.style.gap = '8px';

let activeChordBtn = null;
const getKeyForChord = (chord) => Object.keys(keyMapChords).find(k => keyMapChords[k] === chord) || '';

Object.keys(chordIntervals).forEach(chordName => {
  const btn = document.createElement('button');
  const hotkey = getKeyForChord(chordName);
  
  btn.innerHTML = hotkey ? `${chordName} <small style="color:#777; font-size:9px;">[${hotkey}]</small>` : chordName;
  
  if (chordName === "Major") {
    btn.classList.add('active-chord');
    activeChordBtn = btn;
  }
  
  btn.addEventListener('click', () => {
    if (activeChordBtn) activeChordBtn.classList.remove('active-chord');
    btn.classList.add('active-chord');
    activeChordBtn = btn;
    currentChordType = chordName;
    applyChord(currentChordType);
  });
  
  chordButtonsDOM[chordName] = btn;
  chordBtnContainer.appendChild(btn);
});
presetArea.appendChild(chordBtnContainer);


function triggerNoteChange(noteName, freq) {
  if (activeNoteBtn) activeNoteBtn.classList.remove('active-note');
  const btn = noteButtonsDOM[noteName];
  if (btn) {
    btn.classList.add('active-note');
    activeNoteBtn = btn;
  }
  rootFreqInput.value = freq;
  applyChord(currentChordType); 
  updateMasterVolume();
}

function applyChord(chordType) {
  const intervals = chordIntervals[chordType];
  const rootFreq = parseFloat(rootFreqInput.value) || 440;

  while (tracks.length < intervals.length) { createTrack(); }

  tracks.forEach((track, index) => {
    if (index < intervals.length) {
      const targetFreq = rootFreq * Math.pow(2, intervals[index] / 12);
      track.updateFreq(targetFreq.toFixed(2));
      if (track.isExcluded) trackDivsToggleOff(track); 
    } else {
      if (!track.isExcluded) trackDivsToggleOff(track);
    }
  });
}

function trackDivsToggleOff(track) {
  const trackIndex = tracks.indexOf(track);
  if(trackIndex > -1) {
    const trackDiv = tracksContainer.children[trackIndex];
    const btn = trackDiv.querySelector('button');
    btn.click(); 
  }
}

rootFreqInput.addEventListener('change', () => {
  if (activeNoteBtn) { activeNoteBtn.classList.remove('active-note'); activeNoteBtn = null; }
  applyChord(currentChordType);
});

// --- GLOBAL KEYBOARD EVENT LISTENER ---
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.repeat) return;
  const key = e.key.toLowerCase();

  if (key === ' ') {
    e.preventDefault(); 
    if (isPlaying) stopEngine(); else startEngine();
    return;
  }

  if (keyMapNotes[key]) {
    const noteName = keyMapNotes[key];
    pressedKeys.add(noteName);
    startEngine();
    triggerNoteChange(noteName, baseNotes[noteName]);
    return;
  }

  if (keyMapChords[key]) {
    const chordName = keyMapChords[key];
    if (chordButtonsDOM[chordName]) chordButtonsDOM[chordName].click();
    return;
  }
});

window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  if (keyMapNotes[key]) {
    const noteName = keyMapNotes[key];
    pressedKeys.delete(noteName);
    updateMasterVolume();
  }
});

createTrack(440);