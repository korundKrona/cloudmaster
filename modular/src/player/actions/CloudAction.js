(function () {
    window.CloudAction = class CloudAction {
        /**
         * Подбор, автокрафт, установка и бросок облачных блоков (включая прилипание).
         */
        constructor(controller, scene, config) {
            this.controller = controller;
            this.scene = scene;
            this.config = config;
            this.thrownBlocks = [];
        }

        initPlayerState(player) {
            player.carryingCloud = null;
        }

        reset() {
            this.thrownBlocks = [];
            this.scene.thrownBlocks = this.thrownBlocks;
            this.syncCarriedCloud();
        }

        beforeMove(dt, input) {
            if (input.throwJustDown) {
                this.tryThrowCloud();
            }
            if (input.actionJustDown) {
                this.tryAction();
            }
        }

        afterMove(dt) {
            const scene = this.scene;
            const { TILE_SIZE, COLS, WORLD_WIDTH, GROUND_Y } = this.config;

            // Брошенные блоки: летят горизонтально и прилипают к встреченному блоку, либо пропадают за сценой
            for (let i = this.thrownBlocks.length - 1; i >= 0; i--) {
                const tb = this.thrownBlocks[i];
                tb.x += tb.vx * dt;

                if (tb.x + tb.w < 0 || tb.x > WORLD_WIDTH) {
                    scene.createParticles(
                        Phaser.Math.Clamp(tb.x + tb.w / 2, 0, WORLD_WIDTH),
                        tb.y + tb.h / 2,
                        0xe0f2fe,
                        8
                    );
                    this.thrownBlocks.splice(i, 1);
                    continue;
                }

                let hitBlock = null;
                for (let j = 0; j < scene.blocks.length; j++) {
                    const b = scene.blocks[j];
                    if (b.inactive) continue;
                    if (scene.rectIntersect(tb, b)) {
                        hitBlock = b;
                        break;
                    }
                }
                if (hitBlock) {
                    const hitCol = Math.round(hitBlock.x / TILE_SIZE);
                    const stickCol = tb.vx > 0 ? hitCol - 1 : hitCol + 1;
                    const stickX = stickCol * TILE_SIZE;
                    const stickY = hitBlock.y;
                    const cellOccupied = scene.blocks.some(b =>
                        !b.inactive &&
                        Math.abs(b.x - stickX) < TILE_SIZE * 0.7 &&
                        Math.abs(b.y - stickY) < TILE_SIZE * 0.7
                    );

                    if (stickCol >= 0 && stickCol < COLS && stickY < GROUND_Y && !cellOccupied) {
                        scene.blocks.push({
                            col: stickCol,
                            x: stickX,
                            y: stickY,
                            w: TILE_SIZE,
                            h: TILE_SIZE,
                            type: tb.type || 'normal',
                            hp: 1,
                            maxHp: 1,
                            scaleAnim: 0.4,
                            inactive: false,
                            standTimer: 0
                        });
                    }

                    scene.playSfx('place');
                    scene.triggerHaptic('light');
                    scene.createParticles(stickX + TILE_SIZE / 2, stickY + TILE_SIZE / 2, 0xe0f2fe, 12);
                    this.thrownBlocks.splice(i, 1);
                }
            }
        }

        syncCarriedCloud(preferredType = 'normal') {
            const p = this.controller.player;
            const scene = this.scene;
            if (!p || !scene.inventory) return;
            if (scene.inventory.normal > 0) {
                if (!p.carryingCloud) {
                    p.carryingCloud = { type: preferredType };
                }
            } else {
                p.carryingCloud = null;
            }
        }

        checkAutoCraft() {
            const scene = this.scene;
            const p = this.controller.player;
            let craftedAny = false;
            while (scene.resources.fluff >= 1 && scene.resources.wood >= 1) {
                scene.resources.fluff -= 1;
                scene.resources.wood -= 1;
                scene.inventory.normal += 1;
                craftedAny = true;
            }
            if (craftedAny) {
                this.syncCarriedCloud('normal');
                scene.playSfx('craft');
                scene.triggerHaptic('medium');
                scene.addFloatingText(p.x + p.w / 2, p.y - 24, '+⬜ Облако готово!', '#38bdf8');
                scene.createParticles(p.x + p.w / 2, p.y + p.h / 2, 0x38bdf8, 14);
            }
        }

        getBuildTargetCell() {
            const p = this.controller.player;
            const { TILE_SIZE } = this.config;
            const pCenterX = p.x + p.w / 2;
            const pBottomY = p.y + p.h;
            const baseCol = Math.floor(pCenterX / TILE_SIZE);
            const feetGridY = p.onGround
                ? Math.round(pBottomY / TILE_SIZE) * TILE_SIZE
                : Math.floor((pBottomY + TILE_SIZE * 0.35) / TILE_SIZE) * TILE_SIZE;
            return { col: baseCol + p.facing, y: feetGridY - TILE_SIZE };
        }

        getFrontBodyPickupBlock() {
            const p = this.controller.player;
            const scene = this.scene;
            const { TILE_SIZE, COLS } = this.config;
            const pCenterX = p.x + p.w / 2;
            const pBottomY = p.y + p.h;
            const baseCol = Math.floor(pCenterX / TILE_SIZE);
            const targetCol = baseCol + p.facing;
            if (targetCol < 0 || targetCol >= COLS) return null;

            const feetGridY = p.onGround
                ? Math.round(pBottomY / TILE_SIZE) * TILE_SIZE
                : Math.floor((pBottomY + TILE_SIZE * 0.35) / TILE_SIZE) * TILE_SIZE;
            const isPickable = (b) => !b.inactive && (b.type === 'normal' || b.type === 'natural');
            const frontX = targetCol * TILE_SIZE;
            const bodyY = feetGridY - TILE_SIZE;

            let block = scene.blocks.find(b =>
                isPickable(b) &&
                Math.abs(b.x - frontX) < TILE_SIZE * 0.65 &&
                Math.abs(b.y - bodyY) < TILE_SIZE * 0.65
            );
            if (block) return block;

            // Если игрок чуть зашёл на клетку с блоком на уровне тела
            const selfX = baseCol * TILE_SIZE;
            block = scene.blocks.find(b =>
                isPickable(b) &&
                Math.abs(b.x - selfX) < TILE_SIZE * 0.65 &&
                Math.abs(b.y - bodyY) < TILE_SIZE * 0.65
            );
            return block || null;
        }

        getDiagonalPickupBlock() {
            const p = this.controller.player;
            const scene = this.scene;
            const { TILE_SIZE, COLS } = this.config;
            const pCenterX = p.x + p.w / 2;
            const pBottomY = p.y + p.h;
            const baseCol = Math.floor(pCenterX / TILE_SIZE);
            const targetCol = baseCol + p.facing;
            if (targetCol < 0 || targetCol >= COLS) return null;

            const feetGridY = p.onGround
                ? Math.round(pBottomY / TILE_SIZE) * TILE_SIZE
                : Math.floor((pBottomY + TILE_SIZE * 0.35) / TILE_SIZE) * TILE_SIZE;
            const isPickable = (b) => !b.inactive && (b.type === 'normal' || b.type === 'natural');
            const frontX = targetCol * TILE_SIZE;

            return scene.blocks.find(b =>
                isPickable(b) &&
                Math.abs(b.x - frontX) < TILE_SIZE * 0.65 &&
                Math.abs(b.y - feetGridY) < TILE_SIZE * 0.65
            ) || null;
        }

        getPickupTargetBlock() {
            return this.getFrontBodyPickupBlock() || this.getDiagonalPickupBlock();
        }

        tryAction() {
            const scene = this.scene;
            const p = this.controller.player;
            if (scene.gameState !== 'playing') return;

            // Умная кнопка: если прямо перед лицом есть облако — всегда подбираем (+1 к блокам)
            const frontBlock = this.getFrontBodyPickupBlock();
            if (frontBlock) {
                this.tryPickupCloud(frontBlock);
                return;
            }

            // Если перед лицом пусто и есть блоки в руках/запасе — ставим блок (-1)
            if (scene.inventory.normal > 0 && p.carryingCloud) {
                this.tryPlaceCarriedCloud();
                return;
            }

            // Если блоков нет — пробуем подобрать снизу-впереди под углом
            const diagBlock = this.getDiagonalPickupBlock();
            if (diagBlock) {
                this.tryPickupCloud(diagBlock);
                return;
            }

            scene.addFloatingText(p.x + p.w / 2, p.y - 16, 'Рядом нет облака', '#94a3b8');
        }

        tryPickupCloud(targetBlock = null) {
            const scene = this.scene;
            const p = this.controller.player;
            const { TILE_SIZE } = this.config;
            const block = targetBlock || this.getPickupTargetBlock();
            if (!block) {
                scene.addFloatingText(p.x + p.w / 2, p.y - 16, 'Рядом нет облака', '#94a3b8');
                return;
            }

            const idx = scene.blocks.indexOf(block);
            if (idx !== -1) scene.blocks.splice(idx, 1);

            scene.inventory.normal += 1;
            p.carryingCloud = { type: block.type };
            scene.playSfx('collect');
            scene.triggerHaptic('light');
            scene.createParticles(block.x + TILE_SIZE / 2, block.y + TILE_SIZE / 2, 0xe0f2fe, 10);
            scene.addFloatingText(block.x + TILE_SIZE / 2, block.y, `+1 ⬜ (${scene.inventory.normal})`, '#7dd3fc');
        }

        tryPlaceCarriedCloud() {
            const scene = this.scene;
            const p = this.controller.player;
            const { TILE_SIZE, COLS, GROUND_Y, GOAL_Y } = this.config;
            if (!p.carryingCloud || scene.inventory.normal <= 0) return;

            const target = this.getBuildTargetCell();
            if (target.col < 0 || target.col >= COLS || target.y >= GROUND_Y || target.y < GOAL_Y - TILE_SIZE) {
                scene.addFloatingText(p.x + p.w / 2, p.y - 18, 'Здесь нельзя поставить', '#f87171');
                scene.triggerHaptic('error');
                return;
            }

            const targetX = target.col * TILE_SIZE;
            const targetY = target.y;

            const occupied = scene.blocks.some(b => !b.inactive && Math.abs(b.x - targetX) < TILE_SIZE * 0.8 && Math.abs(b.y - targetY) < TILE_SIZE * 0.8);
            if (occupied) {
                scene.addFloatingText(targetX + TILE_SIZE / 2, targetY - 6, 'Клетка занята', '#cbd5e1');
                scene.triggerHaptic('error');
                return;
            }

            const cloudType = p.carryingCloud.type || 'normal';
            scene.inventory.normal = Math.max(0, scene.inventory.normal - 1);
            p.carryingCloud = scene.inventory.normal > 0 ? { type: 'normal' } : null;

            scene.blocks.push({
                col: target.col,
                x: targetX,
                y: targetY,
                w: TILE_SIZE,
                h: TILE_SIZE,
                type: cloudType,
                hp: 1,
                maxHp: 1,
                scaleAnim: 0.2,
                inactive: false,
                standTimer: 0
            });

            scene.playSfx('place');
            scene.triggerHaptic('light');
            scene.createParticles(targetX + TILE_SIZE / 2, targetY + TILE_SIZE / 2, 0xe0f2fe, 10);
        }

        tryThrowCloud() {
            const scene = this.scene;
            const p = this.controller.player;
            const { THROW_SPEED } = this.config;
            if (scene.gameState !== 'playing') return;
            if (!p.carryingCloud || scene.inventory.normal <= 0) {
                scene.addFloatingText(p.x + p.w / 2, p.y - 16, 'Нет блока для броска', '#94a3b8');
                scene.triggerHaptic('error');
                return;
            }

            const thrownType = p.carryingCloud.type || 'normal';
            scene.inventory.normal = Math.max(0, scene.inventory.normal - 1);
            p.carryingCloud = scene.inventory.normal > 0 ? { type: 'normal' } : null;

            const cx = p.x + p.w / 2;
            const size = 34;
            this.thrownBlocks.push({
                x: cx - size / 2 + p.facing * 10,
                y: p.y - size - 2,
                w: size,
                h: size,
                vx: p.facing * THROW_SPEED,
                type: thrownType
            });

            scene.playSfx('jump');
            scene.triggerHaptic('light');
            scene.createParticles(cx, p.y - 14, 0xe0f2fe, 6);
        }

        onGoalLoopReset() {
            const p = this.controller.player;
            const scene = this.scene;
            p.carryingCloud = scene.inventory.normal > 0 ? { type: 'normal' } : null;
        }
    };
})();
