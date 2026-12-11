(function () {
    window.ParachuteAction = class ParachuteAction {
        /**
         * Парашют, отслеживание скорости падения и урон от жёсткого приземления.
         */
        constructor(controller, scene, config) {
            this.controller = controller;
            this.scene = scene;
            this.config = config;
        }

        initPlayerState(player) {
            player.maxFallVy = 0;
            player.hasParachute = false;
            player.parachuteDeployed = false;
        }

        beforeMove(dt) {
            const p = this.controller.player;
            const { GRAVITY, SAFE_FALL_VELOCITY } = this.config;

            // Парашют раскрывается ровно в тот момент, когда скорость падения уже приведёт к урону (> SAFE_FALL_VELOCITY)
            if (!p.onGround && p.vy > SAFE_FALL_VELOCITY && p.hasParachute) {
                p.parachuteDeployed = true;
            }

            if (p.parachuteDeployed) {
                p.vy += GRAVITY * 0.25 * dt;
                if (p.vy > 210) p.vy = 210;
            }

            if (!p.onGround && p.vy > p.maxFallVy) {
                p.maxFallVy = p.vy;
            }
        }

        onLanding(wasOnGround) {
            const p = this.controller.player;
            const scene = this.scene;
            const { SAFE_FALL_VELOCITY } = this.config;

            if (!wasOnGround) {
                if (p.parachuteDeployed) {
                    p.hasParachute = false;
                    p.parachuteDeployed = false;
                    p.maxFallVy = 0;
                    scene.playSfx('collect');
                    scene.triggerHaptic('medium');
                    scene.addFloatingText(p.x + p.w / 2, p.y - 16, '🪂 Парашют спас от падения!', '#34d399');
                    scene.createParticles(p.x + p.w / 2, p.y + p.h, 0x34d399, 14);
                    return;
                }
                if (p.maxFallVy > SAFE_FALL_VELOCITY) {
                    this.controller.damagePlayer(null, 'Сильный удар при падении с высоты!');
                }
            }

            p.maxFallVy = 0;
            p.parachuteDeployed = false;
        }

        onGoalLoopReset() {
            const p = this.controller.player;
            p.maxFallVy = 0;
            p.parachuteDeployed = false;
        }
    };
})();
