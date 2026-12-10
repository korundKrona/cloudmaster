(function () {
    const {
        TILE_SIZE, WORLD_WIDTH, GROUND_Y, GOAL_METERS, PIXELS_PER_METER
    } = window.GameConfig;

    window.EVENT_REGISTRY = {
        highAltitudeWind: {
            id: 'highAltitudeWind',
            init(scene) {
                scene.wind = {
                    active: false,
                    warning: false,
                    dir: 1,
                    timer: 5 + Math.random() * 6,
                    strength: 85,
                    streaks: []
                };
            },
            update(scene, dt, meters) {
                const w = scene.wind;
                const cam = scene.cameras.main;
                w.timer -= dt;
                if (w.timer <= 0) {
                    if (!w.warning && !w.active) {
                        w.warning = true;
                        w.dir = Math.random() < 0.5 ? 1 : -1;
                        w.timer = 1.35;
                    } else if (w.warning) {
                        w.warning = false;
                        w.active = true;
                        const heightRatio = Math.min(1, meters / GOAL_METERS);
                        w.timer = 1.6 + heightRatio * 3.0;
                        w.strength = 80 + heightRatio * 55;
                    } else {
                        w.active = false;
                        w.warning = false;
                        w.timer = 5 + Math.random() * 6;
                    }
                }

                if (w.active && Math.random() < 0.45) {
                    w.streaks.push({
                        x: w.dir === 1 ? -60 : WORLD_WIDTH + 60,
                        y: cam.scrollY + Math.random() * cam.worldView.height,
                        len: 50 + Math.random() * 70,
                        speed: (420 + Math.random() * 220) * w.dir,
                        alpha: 0.25 + Math.random() * 0.35
                    });
                }

                for (let i = w.streaks.length - 1; i >= 0; i--) {
                    const st = w.streaks[i];
                    st.x += st.speed * dt;
                    if (st.x < -140 || st.x > WORLD_WIDTH + 140) {
                        w.streaks.splice(i, 1);
                    }
                }
            },
            getHorizontalForce(scene) {
                const w = scene.wind;
                if (!w.active || scene.player.hasShield || scene.player.cloudBootsJumps > 0) return 0;
                return w.dir * w.strength * (scene.player.onGround ? 0.45 : 1.0);
            }
        },

        fallingStarsShower: {
            id: 'fallingStarsShower',
            init(scene) {
                scene.starSpawnTimer = 2.0;
            },
            update(scene, dt, meters) {
                const heightProgress = Math.min(1, meters / GOAL_METERS);
                const currentStarInterval = Math.max(0.65, 2.7 - heightProgress * 1.95);
                scene.starSpawnTimer -= dt;
                if (scene.starSpawnTimer <= 0) {
                    scene.starSpawnTimer = currentStarInterval;
                    scene.spawnFallingStar();
                }
            }
        },

        milestoneMeteors: {
            id: 'milestoneMeteors',
            init(scene) {
                scene.maxReachedMeters = 0;
                scene.nextMeteorThreshold = 20 + Math.floor(Math.random() * 6);
            },
            update(scene, dt, meters, rawMeters) {
                if (rawMeters > scene.maxReachedMeters) {
                    scene.maxReachedMeters = rawMeters;
                    if (scene.maxReachedMeters >= scene.nextMeteorThreshold && scene.maxReachedMeters < GOAL_METERS - 15) {
                        scene.spawnBigMeteor();
                        scene.nextMeteorThreshold += 20 + Math.floor(Math.random() * 6);
                    }
                }
            }
        },

        campingAirplanes: {
            id: 'campingAirplanes',
            init(scene) {
                scene.sameHeightAnchorY = GROUND_Y - 40;
                scene.sameHeightTimer = 0;
                scene.airplaneCooldown = 0;
            },
            update(scene, dt, meters) {
                if (scene.airplaneCooldown > 0) scene.airplaneCooldown = Math.max(0, scene.airplaneCooldown - dt);
                const heightDiffPx = Math.abs(scene.player.y - scene.sameHeightAnchorY);
                const tenMetersPx = 10 * PIXELS_PER_METER;
                if (heightDiffPx <= tenMetersPx && meters > 12) {
                    scene.sameHeightTimer += dt;
                    if (scene.sameHeightTimer >= 6.5 && scene.airplaneCooldown <= 0) {
                        scene.spawnAirplane(scene.player.y + 6);
                        scene.airplaneCooldown = 4.5;
                        scene.sameHeightTimer = 3.0;
                    }
                } else {
                    scene.sameHeightAnchorY = scene.player.y;
                    scene.sameHeightTimer = 0;
                }
            }
        },

        verticalRushPenalty: {
            id: 'verticalRushPenalty',
            init(scene) {
                scene.verticalAnchorX = WORLD_WIDTH / 2;
                scene.verticalMoveTimer = 0;
                scene.verticalPenaltyCooldown = 0;
            },
            update(scene, dt, meters) {
                if (scene.verticalPenaltyCooldown > 0) scene.verticalPenaltyCooldown = Math.max(0, scene.verticalPenaltyCooldown - dt);
                const pCenterX = scene.player.x + scene.player.w / 2;
                if (Math.abs(pCenterX - scene.verticalAnchorX) <= TILE_SIZE * 1.15 && meters > 15) {
                    scene.verticalMoveTimer += dt;
                    if (scene.verticalMoveTimer >= 5.2 && scene.verticalPenaltyCooldown <= 0) {
                        scene.showDangerBanner('☄️☄️☄️ Вертикальный подъём! Залп из 3 звёзд!');
                        scene.spawnFallingStar(pCenterX - 36, 1.15);
                        scene.spawnFallingStar(pCenterX, 1.2);
                        scene.spawnFallingStar(pCenterX + 36, 1.15);
                        scene.verticalPenaltyCooldown = 5.5;
                        scene.verticalMoveTimer = 0;
                    }
                } else {
                    scene.verticalAnchorX = pCenterX;
                    scene.verticalMoveTimer = 0;
                }
            }
        }
    };

    window.EventDirector = class EventDirector {
        constructor(scene, registry) {
            this.scene = scene;
            this.eventsList = Object.values(registry);
        }
        resetAll() {
            this.eventsList.forEach(ev => ev.init && ev.init(this.scene));
        }
        updateAll(dt, virtualMeters, rawMeters) {
            this.eventsList.forEach(ev => ev.update && ev.update(this.scene, dt, virtualMeters, rawMeters));
        }
    };
})();
