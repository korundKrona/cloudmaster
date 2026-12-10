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
            autoCenter: Phaser.Scale.NO_CENTER,
            width: window.innerWidth || 800,
            height: window.innerHeight || 600
        },
        scene: [window.SkyClimbScene]
    };

    window.game = new Phaser.Game(phaserConfig);

    // Синхронизация размеров при изменении viewport на мобильных (панель браузера / поворот)
    const syncViewportSize = () => {
        if (!window.game || !window.game.scale) return;
        const container = document.getElementById('phaser-container');
        const w = container ? container.clientWidth : window.innerWidth;
        const h = container ? container.clientHeight : window.innerHeight;
        if (w > 0 && h > 0) {
            window.game.scale.resize(w, h);
        }
    };
    window.addEventListener('resize', syncViewportSize);
    window.addEventListener('orientationchange', () => setTimeout(syncViewportSize, 120));
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', syncViewportSize);
    }

    // Мобильные кнопки только выставляют флаги ввода — вся логика выполняется в update() Phaser
    function setupMobilePointerBtn(id, holdFlag, pressFlag = null) {
        const el = document.getElementById(id);
        if (!el) return;
        let activePointerId = null;

        const onDown = (e) => {
            e.preventDefault();
            window.initAudio();
            if (activePointerId !== null) return;
            activePointerId = e.pointerId;
            if (typeof el.setPointerCapture === 'function') {
                try { el.setPointerCapture(e.pointerId); } catch (_) {}
            }
            el.classList.add('is-pressed');
            if (holdFlag) window.inputState[holdFlag] = true;
            if (pressFlag) window.inputState[pressFlag] = true;
        };

        const onUp = (e) => {
            if (activePointerId === null) return;
            if (e && e.pointerId !== undefined && e.pointerId !== activePointerId) return;
            activePointerId = null;
            el.classList.remove('is-pressed');
            if (holdFlag) window.inputState[holdFlag] = false;
        };

        el.addEventListener('pointerdown', onDown, { passive: false });
        el.addEventListener('pointerup', onUp);
        el.addEventListener('pointercancel', onUp);
        el.addEventListener('lostpointercapture', onUp);
    }

    function resetMobileInput() {
        if (window.inputState) {
            window.inputState.left = false;
            window.inputState.right = false;
            window.inputState.jumpHeld = false;
            window.inputState.jumpPressed = false;
            window.inputState.actionPressed = false;
            window.inputState.throwPressed = false;
        }
        document.querySelectorAll('#mobileControls .is-pressed').forEach(el => el.classList.remove('is-pressed'));
    }

    window.addEventListener('blur', resetMobileInput);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) resetMobileInput();
    });

    setupMobilePointerBtn('mLeft', 'left');
    setupMobilePointerBtn('mRight', 'right');
    setupMobilePointerBtn('mJump', 'jumpHeld', 'jumpPressed');
    setupMobilePointerBtn('mAction', null, 'actionPressed');
    setupMobilePointerBtn('mThrow', null, 'throwPressed');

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
        resetMobileInput();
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
        resetMobileInput();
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
