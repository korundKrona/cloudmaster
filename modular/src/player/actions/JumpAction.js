(function () {
    window.JumpAction = class JumpAction {
        /**
         * Прыжки, coyote time, jump buffer, управляемая дуга и облачные сапоги.
         */
        constructor(controller, scene, config) {
            this.controller = controller;
            this.scene = scene;
            this.config = config;
        }

        initPlayerState(player) {
            player.vy = 0;
            player.coyoteTimer = this.config.COYOTE_TIME;
            player.jumpBufferTimer = 0;
            player.cloudBootsJumps = 0;
            player.jumpedSinceGround = false;
            player.bootsCloudSpawnedThisFall = false;
        }

        beforeMove(dt, input) {
            const p = this.controller.player;
            const { GRAVITY, JUMP_BUFFER_TIME, COYOTE_TIME } = this.config;

            if (input.jumpJustDown) {
                p.jumpBufferTimer = JUMP_BUFFER_TIME;
            } else if (p.jumpBufferTimer > 0) {
                p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
            }

            if (p.onGround) {
                p.coyoteTimer = COYOTE_TIME;
            } else if (p.coyoteTimer > 0) {
                p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
            }

            if (p.jumpBufferTimer > 0 && (p.onGround || p.coyoteTimer > 0)) {
                this.executeJump();
            }

            // Гравитация при обычном прыжке (парашютный режим обрабатывает ParachuteAction)
            if (!p.parachuteDeployed) {
                let gravMult = 1.0;
                // Короткий тап уверенно допрыгивает до следующего яруса (~100 px > 88 px), удержание даёт полный прыжок (~140 px)
                if (p.vy < -220 && !input.jumpHeld) {
                    gravMult = 1.45;
                } else if (!p.onGround && Math.abs(p.vy) < 95) {
                    gravMult = 0.78;
                }
                p.vy += GRAVITY * gravMult * dt;
                if (p.vy > 1150) p.vy = 1150;
            }

            // Облачные ботинки (5 прыжков): в верхней точке прыжка создают облако прямо под ногами без падения
            if (
                p.cloudBootsJumps > 0 &&
                !p.onGround &&
                p.jumpedSinceGround &&
                !p.bootsCloudSpawnedThisFall &&
                input.prevVy <= 0 &&
                p.vy >= 0
            ) {
                p.bootsCloudSpawnedThisFall = true;
                if (this.spawnCloudUnderBoots()) {
                    p.cloudBootsJumps = Math.max(0, p.cloudBootsJumps - 1);
                    if (p.cloudBootsJumps <= 0) {
                        this.scene.addFloatingText(p.x + p.w / 2, p.y - 18, '🥾 Ботинки разрядились', '#94a3b8');
                    }
                }
            }
        }

        spawnCloudUnderBoots() {
            const p = this.controller.player;
            const scene = this.scene;
            const { TILE_SIZE, COLS, GROUND_Y, GOAL_Y } = this.config;

            const pCenterX = p.x + p.w / 2;
            const col = Phaser.Math.Clamp(Math.floor(pCenterX / TILE_SIZE), 0, COLS - 1);
            const targetY = Math.round(p.y + p.h);
            if (targetY >= GROUND_Y - 8 || targetY <= GOAL_Y) return false;

            const targetX = col * TILE_SIZE;
            const occupied = scene.blocks.some(b =>
                !b.inactive &&
                Math.abs(b.x - targetX) < TILE_SIZE * 0.7 &&
                Math.abs(b.y - targetY) < TILE_SIZE * 0.7
            );
            if (!occupied) {
                scene.blocks.push({
                    col,
                    x: targetX,
                    y: targetY,
                    w: TILE_SIZE,
                    h: TILE_SIZE,
                    type: 'normal',
                    hp: 1,
                    maxHp: 1,
                    scaleAnim: 0.25,
                    inactive: false,
                    standTimer: 0
                });
                scene.playSfx('place');
                scene.createParticles(targetX + TILE_SIZE / 2, targetY + TILE_SIZE / 2, 0x7dd3fc, 10);
                return true;
            }
            return false;
        }

        executeJump() {
            const p = this.controller.player;
            const scene = this.scene;
            const { JUMP_VELOCITY } = this.config;

            const windImmune = p.hasShield || p.cloudBootsJumps > 0;
            const windJumpMult = (scene.wind && scene.wind.active && !windImmune) ? 0.92 : 1.0;
            p.vy = JUMP_VELOCITY * windJumpMult;
            p.onGround = false;
            p.coyoteTimer = 0;
            p.jumpBufferTimer = 0;
            p.jumpedSinceGround = true;
            p.bootsCloudSpawnedThisFall = false;
            p.parachuteDeployed = false;
            scene.playSfx('jump');
            scene.triggerHaptic('light');
            scene.createParticles(p.x + p.w / 2, p.y + p.h, 0xffffff, 6);
        }

        tryJump() {
            if (this.scene.gameState !== 'playing') return;
            const p = this.controller.player;
            if (p.onGround || p.coyoteTimer > 0) {
                this.executeJump();
            } else {
                p.jumpBufferTimer = this.config.JUMP_BUFFER_TIME;
            }
        }

        onLanding() {
            const p = this.controller.player;
            p.jumpedSinceGround = false;
            p.bootsCloudSpawnedThisFall = false;
        }

        afterLanding() {
            const p = this.controller.player;
            // Если приземлились и уже нажат буфер прыжка — прыгаем сразу в этом же кадре
            if (p.onGround && p.jumpBufferTimer > 0) {
                this.executeJump();
            }
        }

        onGoalLoopReset() {
            const p = this.controller.player;
            p.vy = 0;
            p.coyoteTimer = this.config.COYOTE_TIME;
            p.jumpBufferTimer = 0;
            p.jumpedSinceGround = false;
            p.bootsCloudSpawnedThisFall = false;
        }
    };
})();
