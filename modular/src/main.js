(function () {
    const { GROUND_Y, PIXELS_PER_METER } = window.GameConfig;

    const phaserConfig = {
        type: Phaser.AUTO,
        parent: 'phaser-container',
        backgroundColor: '#090d16',
        render: {
            antialias: false,
            roundPixels: true,
            powerPreference: 'high-performance'
        },
        fps: {
            target: 60,
            forceSetTimeOut: false
        },
        scale: {
            mode: Phaser.Scale.RESIZE,
            autoCenter: Phaser.Scale.CENTER_BOTH,
            width: window.innerWidth || 800,
            height: window.innerHeight || 600
        },
        scene: [window.SkyClimbScene]
    };

    window.game = new Phaser.Game(phaserConfig);

    function setupMobileHoldBtn(id, keyName, onPressAction = null) {
        const el = document.getElementById(id);
        if (!el) return;
        const startHandler = (e) => {
            e.preventDefault();
            window.initAudio();
            el.classList.add('is-pressed');
            if (keyName) window.inputState[keyName] = true;
            if (onPressAction) onPressAction();
        };
        const endHandler = (e) => {
            if (e) e.preventDefault();
            el.classList.remove('is-pressed');
            if (keyName) window.inputState[keyName] = false;
        };
        el.addEventListener('touchstart', startHandler, { passive: false });
        el.addEventListener('touchend', endHandler, { passive: false });
        el.addEventListener('touchcancel', endHandler, { passive: false });
        el.addEventListener('mousedown', startHandler);
        el.addEventListener('mouseup', endHandler);
        el.addEventListener('mouseleave', endHandler);
    }

    setupMobileHoldBtn('mLeft', 'left');
    setupMobileHoldBtn('mRight', 'right');
    setupMobileHoldBtn('mJump', 'up', () => window.activeScene && window.activeScene.tryJump());
    setupMobileHoldBtn('mBuild', null, () => window.activeScene && window.activeScene.tryBuildDiagonalBlock());
    setupMobileHoldBtn('mBurn', null, () => window.activeScene && window.activeScene.tryBurnDiagonalBlock());

    const btnSound = document.getElementById('btnSound');
    const btnLeaderboard = document.getElementById('btnLeaderboard');
    const btnHelp = document.getElementById('btnHelp');
    const btnStart = document.getElementById('btnStart');
    const btnShareTg = document.getElementById('btnShareTg');
    const overlayModal = document.getElementById('overlayModal');
    const modalIcon = document.getElementById('modalIcon');
    const modalTitle = document.getElementById('modalTitle');
    const modalDesc = document.getElementById('modalDesc');
    const modalRules = document.getElementById('modalRules');
    const scoreboardSection = document.getElementById('scoreboardSection');

    btnSound.addEventListener('click', () => {
        window.initAudio();
        window.soundEnabled = !window.soundEnabled;
        btnSound.textContent = window.soundEnabled ? '🔊' : '🔇';
    });

    btnLeaderboard.addEventListener('click', () => {
        if (window.activeScene && window.activeScene.gameState === 'playing') {
            window.activeScene.gameState = 'paused';
        }
        const currentMeters = window.activeScene
            ? Math.max(0, Math.round((GROUND_Y - (window.activeScene.player.y + window.activeScene.player.h)) / PIXELS_PER_METER))
            : 0;
        modalIcon.textContent = '🏆🚀';
        modalTitle.textContent = 'Таблица рекордов';
        modalDesc.innerHTML = 'Лучшие восхождения космонавтов по достигнутой высоте.';
        modalRules.classList.add('hidden');
        window.renderScoreboard(window.getScoreboard(), null, currentMeters);
        btnStart.textContent = (window.activeScene && window.activeScene.gameState === 'paused') ? 'Продолжить восхождение 🚀' : 'Играть 🚀';
        btnShareTg.classList.add('hidden');
        overlayModal.classList.remove('hidden');
    });

    btnHelp.addEventListener('click', () => {
        if (window.activeScene && window.activeScene.gameState === 'playing') {
            window.activeScene.gameState = 'paused';
        }
        modalIcon.textContent = '👨‍🚀🚀';
        modalTitle.textContent = 'Правила восхождения';
        modalDesc.innerHTML = 'Собирайте <b>6 частей ракеты</b> и поднимайтесь к звёздному небу на высоту 700 м!';
        modalRules.classList.remove('hidden');
        scoreboardSection.classList.add('hidden');
        btnStart.textContent = (window.activeScene && window.activeScene.gameState === 'paused') ? 'Продолжить восхождение 🚀' : 'Начать игру 🚀';
        btnShareTg.classList.add('hidden');
        overlayModal.classList.remove('hidden');
    });

    btnStart.addEventListener('click', () => {
        window.initAudio();
        window.triggerHaptic('medium');
        if (!window.activeScene) return;

        if (window.activeScene.gameState === 'paused') {
            window.activeScene.gameState = 'playing';
            overlayModal.classList.add('hidden');
            return;
        }
        window.activeScene.initWorld();
        window.activeScene.gameState = 'playing';
        overlayModal.classList.add('hidden');
    });

    btnShareTg.addEventListener('click', () => {
        const currentMeters = window.activeScene
            ? Math.max(0, Math.round((GROUND_Y - (window.activeScene.player.y + window.activeScene.player.h)) / PIXELS_PER_METER))
            : 0;
        const partsCount = window.activeScene ? window.activeScene.collectedRocketParts.length : 0;
        const shareText = `🚀 Я поднялся на высоту ${currentMeters} м и собрал ${partsCount}/6 частей ракеты в игре «Путь к звёздному небу»! Попробуй побить мой рекорд!`;
        if (window.tg && typeof window.tg.openTelegramLink === 'function') {
            const url = `https://t.me/share/url?url=${encodeURIComponent(window.location.href)}&text=${encodeURIComponent(shareText)}`;
            window.tg.openTelegramLink(url);
        } else {
            const tmp = document.createElement('textarea');
            tmp.value = shareText;
            document.body.appendChild(tmp);
            tmp.select();
            document.execCommand('copy');
            document.body.removeChild(tmp);
            btnShareTg.textContent = 'Скопировано! ✅';
            setTimeout(() => { btnShareTg.textContent = 'Поделиться ✈️'; }, 2000);
        }
    });
})();
