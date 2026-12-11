(function () {
    window.HealthAction = class HealthAction {
        /**
         * Управление здоровьем, неуязвимостью и энергетическим щитом персонажа.
         */
        constructor(controller, scene, config) {
            this.controller = controller;
            this.scene = scene;
            this.config = config;
        }

        initPlayerState(player) {
            player.hp = 3;
            player.maxHp = 3;
            player.invulnTimer = 0;
            player.hasShield = false;
            player.shieldTimer = 0;
        }

        beforeMove(dt) {
            const p = this.controller.player;
            if (p.invulnTimer > 0) {
                p.invulnTimer = Math.max(0, p.invulnTimer - dt);
            }

            if (p.hasShield) {
                p.shieldTimer = Math.max(0, p.shieldTimer - dt);
                if (p.shieldTimer <= 0) {
                    p.hasShield = false;
                    this.scene.addFloatingText(p.x + p.w / 2, p.y - 16, '🛡️ Щит разрядился', '#94a3b8');
                }
            }
        }

        damage(sourceX, reasonText = 'Удар!') {
            const p = this.controller.player;
            const scene = this.scene;
            if (p.invulnTimer > 0) return;

            if (p.hasShield) {
                p.hasShield = false;
                p.shieldTimer = 0;
                p.invulnTimer = 1.2;
                scene.playSfx('shield');
                scene.triggerHaptic('medium');
                scene.createParticles(p.x + p.w / 2, p.y + p.h / 2, 0x38bdf8, 22);
                scene.addFloatingText(p.x + p.w / 2, p.y - 16, '🛡️ Щит спас от удара!', '#38bdf8');
                return;
            }

            p.hp--;
            p.invulnTimer = 1.5;
            scene.screenShake = 10;
            scene.playSfx('hit');
            scene.triggerHaptic('error');
            scene.createParticles(p.x + p.w / 2, p.y + p.h / 2, 0xef4444, 18);
            scene.addFloatingText(p.x + p.w / 2, p.y - 14, `💔 ${reasonText}`, '#f87171');

            if (sourceX !== null) {
                p.vy = -260;
                p.vx = (p.x + p.w / 2 < sourceX) ? -210 : 210;
            }

            scene.updateHUD();
            if (p.hp <= 0) {
                scene.endGame(false, 'Скафандр получил критические повреждения!');
            }
        }
    };
})();
