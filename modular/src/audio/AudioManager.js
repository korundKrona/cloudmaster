window.tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
window.tgPlayerName = 'Космонавт';

if (window.tg) {
    try {
        window.tg.ready();
        window.tg.expand();
        if (typeof window.tg.disableVerticalSwipes === 'function') window.tg.disableVerticalSwipes();
        if (window.tg.setHeaderColor) window.tg.setHeaderColor('#090d16');
        if (window.tg.setBackgroundColor) window.tg.setBackgroundColor('#090d16');
        if (window.tg.initDataUnsafe && window.tg.initDataUnsafe.user) {
            const u = window.tg.initDataUnsafe.user;
            window.tgPlayerName = u.first_name + (u.last_name ? ' ' + u.last_name[0] + '.' : '');
        }
    } catch (e) {}
}

window.triggerHaptic = function (type = 'light') {
    if (!window.tg || !window.tg.HapticFeedback) return;
    try {
        if (type === 'light' || type === 'medium' || type === 'heavy') {
            window.tg.HapticFeedback.impactOccurred(type);
        } else if (type === 'success' || type === 'warning' || type === 'error') {
            window.tg.HapticFeedback.notificationOccurred(type);
        }
    } catch (e) {}
};

let audioCtx = null;
window.soundEnabled = true;

window.initAudio = function () {
    try {
        if (!audioCtx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return;
            audioCtx = new AudioContext();
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
    } catch (e) {}
};

window.playSound = function (type) {
    if (!window.soundEnabled || !audioCtx) return;
    try {
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);

        if (type === 'jump') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(240, now);
            osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
            gain.gain.setValueAtTime(0.14, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
            osc.start(now);
            osc.stop(now + 0.15);
        } else if (type === 'collect') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(523.25, now);
            osc.frequency.setValueAtTime(659.25, now + 0.06);
            gain.gain.setValueAtTime(0.14, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
            osc.start(now);
            osc.stop(now + 0.18);
        } else if (type === 'rocket_part') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(440, now);
            osc.frequency.setValueAtTime(554.37, now + 0.08);
            osc.frequency.setValueAtTime(659.25, now + 0.16);
            osc.frequency.setValueAtTime(880, now + 0.24);
            gain.gain.setValueAtTime(0.2, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
            osc.start(now);
            osc.stop(now + 0.42);
        } else if (type === 'craft') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(440, now);
            osc.frequency.setValueAtTime(587.33, now + 0.07);
            osc.frequency.setValueAtTime(880, now + 0.14);
            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
            osc.start(now);
            osc.stop(now + 0.28);
        } else if (type === 'place') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(320, now);
            osc.frequency.exponentialRampToValueAtTime(190, now + 0.09);
            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
            osc.start(now);
            osc.stop(now + 0.1);
        } else if (type === 'burn') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(280, now);
            osc.frequency.exponentialRampToValueAtTime(95, now + 0.16);
            gain.gain.setValueAtTime(0.16, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
            osc.start(now);
            osc.stop(now + 0.17);
        } else if (type === 'shield') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(700, now);
            osc.frequency.exponentialRampToValueAtTime(300, now + 0.22);
            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
            osc.start(now);
            osc.stop(now + 0.23);
        } else if (type === 'hit') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(160, now);
            osc.frequency.exponentialRampToValueAtTime(45, now + 0.3);
            gain.gain.setValueAtTime(0.22, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
            osc.start(now);
            osc.stop(now + 0.32);
        } else if (type === 'win') {
            const notes = [523.25, 659.25, 783.99, 1046.5];
            notes.forEach((n, idx) => {
                const o = audioCtx.createOscillator();
                const g = audioCtx.createGain();
                o.type = 'triangle';
                o.connect(g);
                g.connect(audioCtx.destination);
                o.frequency.setValueAtTime(n, now + idx * 0.12);
                g.gain.setValueAtTime(0.18, now + idx * 0.12);
                g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.35);
                o.start(now + idx * 0.12);
                o.stop(now + idx * 0.12 + 0.35);
            });
        }
    } catch (e) {}
};
