(function () {
    window.MoveAction = class MoveAction {
        /**
         * Горизонтальное движение, развороты, границы мира, боковые коллизии и анимация шага.
         */
        constructor(controller, scene, config) {
            this.controller = controller;
            this.scene = scene;
            this.config = config;
        }

        initPlayerState(player) {
            player.vx = 0;
            player.facing = 1;
            player.walkFrame = 0;
        }

        beforeMove(dt, input) {
            const p = this.controller.player;
            const { MOVE_SPEED } = this.config;
            const windPush = window.EVENT_REGISTRY.highAltitudeWind.getHorizontalForce(this.scene);

            let targetMoveVx = 0;
            if (input.leftDown && !input.rightDown) {
                targetMoveVx = -MOVE_SPEED;
                p.facing = -1;
                if (p.onGround) p.walkFrame += dt * 14;
            } else if (input.rightDown && !input.leftDown) {
                targetMoveVx = MOVE_SPEED;
                p.facing = 1;
                if (p.onGround) p.walkFrame += dt * 14;
            } else if (p.onGround) {
                p.walkFrame = 0;
            }

            const accel = p.onGround ? 5000 : 3800;
            const desiredVx = targetMoveVx + windPush;
            const diffVx = desiredVx - p.vx;
            const maxStepVx = accel * dt;
            if (Math.abs(diffVx) <= maxStepVx) {
                p.vx = desiredVx;
            } else {
                p.vx += Math.sign(diffVx) * maxStepVx;
            }
        }

        integrateX(dt) {
            const p = this.controller.player;
            const scene = this.scene;
            const { WORLD_WIDTH } = this.config;

            const prevX = p.x;
            p.x += p.vx * dt;
            if (p.x < 0) p.x = 0;
            if (p.x + p.w > WORLD_WIDTH) p.x = WORLD_WIDTH - p.w;

            // При ходьбе/нахождении сбоку блок твёрдый по X; при прыжке вверх (vy < 0) не цепляется
            if (p.vy >= 0) {
                for (let i = 0; i < scene.blocks.length; i++) {
                    const b = scene.blocks[i];
                    if (b.inactive || b.type === 'lightning') continue;
                    const verticalOverlap = (p.y + p.h) > (b.y + 8) && p.y < (b.y + b.h - 4);
                    if (!verticalOverlap) continue;
                    if (scene.rectIntersect(p, b)) {
                        if (prevX + p.w <= b.x + 2) {
                            p.x = b.x - p.w;
                            p.vx = 0;
                        } else if (prevX >= b.x + b.w - 2) {
                            p.x = b.x + b.w;
                            p.vx = 0;
                        }
                    }
                }
            }
        }

        onGoalLoopReset() {
            const p = this.controller.player;
            p.vx = 0;
        }
    };
})();
