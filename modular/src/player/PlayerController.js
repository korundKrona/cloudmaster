(function () {
    window.PlayerController = class PlayerController {
        /**
         * Единый контроллер персонажа: инициализация player, опрос ввода и диспетчеризация модулей действий.
         */
        constructor(scene, config) {
            this.scene = scene;
            this.config = config;
            this.actions = [];
            this.actionMap = new Map();
            this.player = null;

            this.setupInput();
            this.registerDefaultActions();
        }

        setupInput() {
            const keyboard = this.scene.input.keyboard;
            this.keys = keyboard.addKeys({
                left: Phaser.Input.Keyboard.KeyCodes.LEFT,
                right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
                up: Phaser.Input.Keyboard.KeyCodes.UP,
                a: Phaser.Input.Keyboard.KeyCodes.A,
                d: Phaser.Input.Keyboard.KeyCodes.D,
                w: Phaser.Input.Keyboard.KeyCodes.W,
                e: Phaser.Input.Keyboard.KeyCodes.E,
                space: Phaser.Input.Keyboard.KeyCodes.SPACE,
                q: Phaser.Input.Keyboard.KeyCodes.Q,
                f: Phaser.Input.Keyboard.KeyCodes.F
            });
            keyboard.addCapture([
                Phaser.Input.Keyboard.KeyCodes.UP,
                Phaser.Input.Keyboard.KeyCodes.DOWN,
                Phaser.Input.Keyboard.KeyCodes.LEFT,
                Phaser.Input.Keyboard.KeyCodes.RIGHT,
                Phaser.Input.Keyboard.KeyCodes.SPACE
            ]);
        }

        registerDefaultActions() {
            const registry = [
                ['health', window.HealthAction],
                ['cloud', window.CloudAction],
                ['jump', window.JumpAction],
                ['move', window.MoveAction],
                ['parachute', window.ParachuteAction]
            ];
            for (const [name, ActionClass] of registry) {
                if (typeof ActionClass === 'function') {
                    this.registerAction(name, new ActionClass(this, this.scene, this.config));
                }
            }
        }

        registerAction(name, action) {
            this.actionMap.set(name, action);
            this.actions.push(action);
            return action;
        }

        getAction(name) {
            return this.actionMap.get(name) || null;
        }

        initPlayer() {
            const { WORLD_WIDTH, GROUND_Y } = this.config;
            window.inputState.jumpPressed = false;
            window.inputState.actionPressed = false;
            window.inputState.throwPressed = false;

            this.player = {
                x: WORLD_WIDTH / 2 - 14,
                y: GROUND_Y - 40,
                w: 28,
                h: 40,
                onGround: true
            };

            for (const action of this.actions) {
                if (typeof action.initPlayerState === 'function') {
                    action.initPlayerState(this.player);
                }
            }

            this.scene.player = this.player;

            for (const action of this.actions) {
                if (typeof action.reset === 'function') {
                    action.reset();
                }
            }

            return this.player;
        }

        readInput(prevVy) {
            const inputState = window.inputState;
            const keys = this.keys;

            const input = {
                prevVy,
                leftDown: inputState.left || keys.left.isDown || keys.a.isDown,
                rightDown: inputState.right || keys.right.isDown || keys.d.isDown,
                jumpHeld: inputState.jumpHeld || keys.up.isDown || keys.w.isDown,
                jumpJustDown: inputState.jumpPressed ||
                    Phaser.Input.Keyboard.JustDown(keys.up) ||
                    Phaser.Input.Keyboard.JustDown(keys.w),
                actionJustDown: inputState.actionPressed ||
                    Phaser.Input.Keyboard.JustDown(keys.e) ||
                    Phaser.Input.Keyboard.JustDown(keys.space),
                throwJustDown: inputState.throwPressed ||
                    Phaser.Input.Keyboard.JustDown(keys.q) ||
                    Phaser.Input.Keyboard.JustDown(keys.f)
            };

            inputState.jumpPressed = false;
            inputState.actionPressed = false;
            inputState.throwPressed = false;

            return input;
        }

        notifyLanding(wasOnGround) {
            for (const action of this.actions) {
                if (typeof action.onLanding === 'function') {
                    action.onLanding(wasOnGround);
                }
            }
        }

        notifyGoalLoopReset() {
            for (const action of this.actions) {
                if (typeof action.onGoalLoopReset === 'function') {
                    action.onGoalLoopReset();
                }
            }
        }

        damagePlayer(sourceX, reasonText) {
            const health = this.getAction('health');
            if (health) health.damage(sourceX, reasonText);
        }

        update(dt) {
            const p = this.player;
            const scene = this.scene;
            const { WORLD_WIDTH, GROUND_Y, GOAL_METERS, ROCKET_PART_DEFS } = this.config;

            const input = this.readInput(p.vy);

            // 1. Обновление всех модулей действий до перемещения
            for (const action of this.actions) {
                if (typeof action.beforeMove === 'function') {
                    action.beforeMove(dt, input);
                }
            }
            if (scene.gameState !== 'playing') return false;

            // 2. Горизонтальное перемещение и боковая коллизия
            const moveAction = this.getAction('move');
            if (moveAction) {
                moveAction.integrateX(dt);
            }

            // 3. Вертикальное перемещение и приземление на землю / one-way платформы
            const wasOnGround = p.onGround;
            const prevBottom = p.y + p.h;
            p.y += p.vy * dt;
            const nextBottom = p.y + p.h;
            p.onGround = false;

            const hurtBox = { x: p.x + 4, y: p.y + 4, w: p.w - 8, h: p.h - 6 };
            let landedBlock = null;

            for (let i = 0; i < scene.blocks.length; i++) {
                const b = scene.blocks[i];
                if (b.inactive) continue;

                if (b.type === 'lightning') {
                    if (scene.rectIntersect(hurtBox, b)) {
                        this.damagePlayer(b.x + b.w / 2, 'Удар молнии ⚡!');
                        if (scene.gameState !== 'playing') return false;
                    }
                    continue;
                }

                if (p.vy >= 0 && nextBottom < GROUND_Y) {
                    const overlapX = (p.x + p.w) > b.x && p.x < (b.x + b.w);
                    if (overlapX && prevBottom <= b.y + 8 && nextBottom >= b.y) {
                        if (!landedBlock || b.y < landedBlock.y) {
                            landedBlock = b;
                        }
                    }
                }
            }

            if (nextBottom >= GROUND_Y) {
                p.y = GROUND_Y - p.h;
                this.notifyLanding(wasOnGround);
                if (scene.gameState !== 'playing') return false;
                p.vy = 0;
                p.onGround = true;
            } else if (landedBlock) {
                p.y = landedBlock.y - p.h;
                this.notifyLanding(wasOnGround);
                if (scene.gameState !== 'playing') return false;
                p.vy = 0;
                p.onGround = true;

                if (landedBlock.type === 'goal') {
                    if (scene.collectedRocketParts.length >= ROCKET_PART_DEFS.length) {
                        scene.endGame(true);
                        return false;
                    } else {
                        const missing = ROCKET_PART_DEFS.length - scene.collectedRocketParts.length;
                        scene.altitudeLoopBonus = GOAL_METERS;
                        scene.lastSkyProgress = -1;
                        p.x = WORLD_WIDTH / 2 - p.w / 2;
                        p.y = GROUND_Y - p.h;
                        p.onGround = true;
                        this.notifyGoalLoopReset();

                        scene.sameHeightAnchorY = p.y;
                        scene.sameHeightTimer = 0;
                        scene.verticalAnchorX = p.x + p.w / 2;
                        scene.verticalMoveTimer = 0;

                        scene.playSfx('shield');
                        scene.triggerHaptic('warning');
                        scene.createParticles(p.x + p.w / 2, p.y + p.h / 2, 0x38bdf8, 22);
                        scene.addFloatingText(p.x + p.w / 2, p.y - 20, `🔄 Возврат на старт! Осталось ракет: ${missing}/6`, '#fde047');
                        scene.showDangerBanner(`🚀 Не хватает ${missing} ч. ракеты! Возврат на старт (уровень высоты сохранён)`);
                        scene.snapCameraToPlayer();
                        scene.updateHUD();
                        return false;
                    }
                }
            }

            // 4. Реакции сразу после приземления (например, jump buffer)
            for (const action of this.actions) {
                if (typeof action.afterLanding === 'function') {
                    action.afterLanding();
                }
            }

            // 5. Пост-обработка действий (полёт брошенных блоков и др.)
            for (const action of this.actions) {
                if (typeof action.afterMove === 'function') {
                    action.afterMove(dt, input);
                }
            }

            return true;
        }
    };
})();
