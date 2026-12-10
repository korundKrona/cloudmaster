(function () {
    const {
        TILE_SIZE, COLS, WORLD_WIDTH, GROUND_Y, GOAL_METERS,
        PIXELS_PER_METER, GOAL_Y, GRAVITY, JUMP_VELOCITY,
        MOVE_SPEED, SAFE_FALL_VELOCITY, COYOTE_TIME,
        JUMP_BUFFER_TIME, THROW_SPEED, MAX_SHIELDS_PER_50M,
        MAX_BOOTS_PER_50M, ROCKET_PART_DEFS
    } = window.GameConfig;

    const CLOUD_SHAPES = [
        // Горизонтальные (2–4)
        [[0, 0], [1, 0]],
        [[0, 0], [1, 0], [2, 0]],
        [[0, 0], [1, 0], [2, 0], [3, 0]],
        // Вертикальные палки разной длины (2–4 в ряд)
        [[0, 0], [0, -1]],
        [[0, 0], [0, -1], [0, -2]],
        [[0, 0], [0, -1], [0, -2], [0, -3]],
        // Фигуры тетриса (O, L, J, T, S, Z)
        [[0, 0], [1, 0], [0, -1], [1, -1]],
        [[0, 0], [1, 0], [2, 0], [0, -1]],
        [[0, 0], [1, 0], [2, 0], [2, -1]],
        [[0, 0], [1, 0], [0, -1], [0, -2]],
        [[0, 0], [1, 0], [1, -1], [1, -2]],
        [[0, 0], [1, 0], [2, 0], [1, -1]],
        [[0, 0], [1, 0], [1, -1], [2, -1]],
        [[1, 0], [2, 0], [0, -1], [1, -1]]
    ];

    window.inputState = {
        left: false,
        right: false,
        jumpHeld: false,
        jumpPressed: false,
        actionPressed: false,
        throwPressed: false
    };
    window.activeScene = null;

    window.SkyClimbScene = class SkyClimbScene extends Phaser.Scene {
        constructor() {
            super({ key: 'SkyClimbScene' });
        }

        create() {
            window.activeScene = this;

            // Поддержка мультитача на мобильных (ходьба + прыжок/действие одновременно)
            this.input.addPointer(2);

            this.skyGfx = this.add.graphics().setScrollFactor(0).setDepth(0);
            this.worldGfx = this.add.graphics().setDepth(10);
            this.fgGfx = this.add.graphics().setDepth(20);

            this.textPool = [];
            this.textPoolCursor = 0;

            this.lastSkyProgress = -1;
            this.lastSkyWidth = 0;
            this.lastSkyHeight = 0;
            this.lastSkyZoom = 0;
            this.hudCache = {
                hp: -1, meters: -1, parts: -1,
                parachute: null, shieldSecs: -1, bootsJumps: -1,
                fluff: -1, wood: -1, normal: -1,
                carrying: null, throwDisabled: null
            };

            this.eventDirector = new window.EventDirector(this, window.EVENT_REGISTRY);

            // Единый набор клавиш Phaser — опрашивается в одном игровом цикле update()
            this.keys = this.input.keyboard.addKeys({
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
            this.input.keyboard.addCapture([
                Phaser.Input.Keyboard.KeyCodes.UP,
                Phaser.Input.Keyboard.KeyCodes.DOWN,
                Phaser.Input.Keyboard.KeyCodes.LEFT,
                Phaser.Input.Keyboard.KeyCodes.RIGHT,
                Phaser.Input.Keyboard.KeyCodes.SPACE
            ]);

            this.gameState = 'menu';
            this.worldTime = 0;
            this.screenShake = 0;
            this.dangerBannerTimer = 0;
            this.camCenter = { x: WORLD_WIDTH / 2, y: GROUND_Y - 120 };

            // Встроенные события Phaser для жизненного цикла и ресайза
            this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
            this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
            this.tgViewportHandler = () => this.handleResize();
            if (window.tg && typeof window.tg.onEvent === 'function') {
                window.tg.onEvent('viewportChanged', this.tgViewportHandler);
            }

            this.initWorld();
            this.handleResize();
            this.renderScene();
        }

        onShutdown() {
            this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
            if (window.tg && typeof window.tg.offEvent === 'function') {
                window.tg.offEvent('viewportChanged', this.tgViewportHandler);
            }
        }

        playSfx(type) {
            window.playSound(type);
        }

        triggerHaptic(type) {
            window.triggerHaptic(type);
        }

        getWorldText(x, y, text, styleObj) {
            let txt = this.textPool[this.textPoolCursor];
            if (!txt) {
                txt = this.add.text(x, y, text, styleObj).setOrigin(0.5).setDepth(25);
                txt._cachedStyleKey = styleObj.color + '|' + styleObj.fontSize;
                this.textPool.push(txt);
            } else {
                txt.setPosition(x, y);
                if (txt.text !== text) txt.setText(text);
                const styleKey = styleObj.color + '|' + styleObj.fontSize;
                if (txt._cachedStyleKey !== styleKey) {
                    txt.setStyle(styleObj);
                    txt._cachedStyleKey = styleKey;
                }
                txt.setAlpha(1);
                if (!txt.visible) txt.setVisible(true);
            }
            this.textPoolCursor++;
            return txt;
        }

        resetTextPool() {
            for (let i = 0; i < this.textPool.length; i++) {
                if (this.textPool[i].visible) this.textPool[i].setVisible(false);
            }
            this.textPoolCursor = 0;
        }

        handleResize() {
            const w = Math.max(1, this.scale.width || window.innerWidth || 600);
            const h = Math.max(1, this.scale.height || window.innerHeight || 600);
            const minDesiredWorldWidth = 540;
            const zoom = w < minDesiredWorldWidth ? Math.max(0.25, w / minDesiredWorldWidth) : 1;

            const cam = this.cameras.main;
            cam.setSize(w, h);
            cam.setZoom(zoom);

            this.lastSkyProgress = -1;
            this.snapCameraToPlayer();
            if (this.gameState !== 'playing') {
                this.renderScene();
            }
        }

        computeTargetCameraCenter() {
            const cam = this.cameras.main;
            const zoom = cam.zoom || 1;
            const logicalW = (cam.width || this.scale.width || 600) / zoom;
            const logicalH = (cam.height || this.scale.height || 600) / zoom;

            const playerCenterX = this.player.x + this.player.w / 2;
            let targetX;
            if (logicalW >= WORLD_WIDTH) {
                targetX = WORLD_WIDTH / 2;
            } else {
                targetX = Phaser.Math.Clamp(playerCenterX, logicalW / 2, WORLD_WIDTH - logicalW / 2);
            }

            // На мобильных HUD сверху и кнопки снизу, поэтому держим космонавта чуть выше нижней трети
            const isMobile = (cam.width || window.innerWidth) < 768;
            const playerScreenRatio = isMobile ? 0.56 : 0.62;
            const targetY = this.player.y - logicalH * (playerScreenRatio - 0.5);

            return { x: targetX, y: targetY };
        }

        snapCameraToPlayer() {
            if (!this.player) return;
            const cam = this.cameras.main;
            const target = this.computeTargetCameraCenter();
            this.camCenter.x = target.x;
            this.camCenter.y = target.y;
            cam.centerOn(target.x, target.y);
        }

        initWorld() {
            this.blocks = [];
            this.items = [];
            this.fallingStars = [];
            this.meteors = [];
            this.airplanes = [];
            this.bugs = [];
            this.thrownBlocks = [];
            this.particles = [];
            this.floatingTexts = [];
            this.collectedRocketParts = [];
            this.levelRefillCooldowns = {};
            this.shieldSpawnsByBucket = {};
            this.bootsSpawnsByBucket = {};
            this.altitudeLoopBonus = 0;
            this.lastSkyProgress = -1;
            this.hudCache.hp = -1;
            this.hudCache.carrying = null;
            this.hudCache.shieldSecs = -1;
            this.hudCache.bootsJumps = -1;
            this.hudCache.throwDisabled = null;

            window.inputState.jumpPressed = false;
            window.inputState.actionPressed = false;
            window.inputState.throwPressed = false;

            this.eventDirector.resetAll();
            this.driftItemTimer = 1.8;
            this.gearSpawnTimer = 7.0;

            this.player = {
                x: WORLD_WIDTH / 2 - 14,
                y: GROUND_Y - 40,
                w: 28,
                h: 40,
                vx: 0,
                vy: 0,
                maxFallVy: 0,
                onGround: true,
                coyoteTimer: COYOTE_TIME,
                jumpBufferTimer: 0,
                facing: 1,
                hp: 3,
                maxHp: 3,
                invulnTimer: 0,
                walkFrame: 0,
                hasParachute: false,
                hasShield: false,
                shieldTimer: 0,
                cloudBootsJumps: 0,
                jumpedSinceGround: false,
                bootsCloudSpawnedThisFall: false,
                parachuteDeployed: false,
                carryingCloud: null
            };

            this.resources = { fluff: 0, wood: 0 };
            this.inventory = { normal: 6 };
            this.syncCarriedCloud();

            document.getElementById('dangerBanner').classList.add('hidden');

            this.bgStars = [];
            for (let i = 0; i < 340; i++) {
                this.bgStars.push({
                    x: Math.random() * WORLD_WIDTH,
                    y: GOAL_Y - 500 + Math.random() * (Math.abs(GOAL_Y) + 300),
                    size: 1 + Math.random() * 2.2
                });
            }

            this.bgClouds = [];
            for (let i = 0; i < 55; i++) {
                this.bgClouds.push({
                    x: Math.random() * WORLD_WIDTH,
                    y: -150 - Math.random() * (Math.abs(GOAL_Y) * 0.8),
                    w: 75 + Math.random() * 110,
                    h: 28 + Math.random() * 22,
                    speed: 7 + Math.random() * 13
                });
            }

            this.spawnItem(TILE_SIZE * 2.5, GROUND_Y - 22, 'fluff', false, null, 2);
            this.spawnItem(TILE_SIZE * 4.5, GROUND_Y - 22, 'wood', false, null, 2);
            this.spawnItem(TILE_SIZE * 6.5, GROUND_Y - 22, 'bundle', false, null, 4);
            this.spawnItem(TILE_SIZE * 13.5, GROUND_Y - 22, 'fluff', false, null, 2);
            this.spawnItem(TILE_SIZE * 15.5, GROUND_Y - 22, 'wood', false, null, 2);
            this.spawnItem(TILE_SIZE * 17.5, GROUND_Y - 22, 'parachute');

            const stepY = TILE_SIZE * 2;
            const goalGridY = Math.round(GOAL_Y / TILE_SIZE) * TILE_SIZE;
            const occupiedCells = new Set();
            let levelIdx = 0;

            for (let gridY = -stepY; gridY >= goalGridY + stepY; gridY -= stepY) {
                levelIdx++;
                const islandsCount = levelIdx < 32 ? 2 : 1;

                for (let isl = 0; isl < islandsCount; isl++) {
                    // Выбираем горизонтальные, вертикальные (2-4) или тетрис-фигуры
                    const shape = (levelIdx <= 2 || Math.random() < 0.42)
                        ? CLOUD_SHAPES[Math.floor(Math.random() * 3)]
                        : CLOUD_SHAPES[Math.floor(Math.random() * CLOUD_SHAPES.length)];

                    let maxDc = 0;
                    for (const [dc] of shape) {
                        if (dc > maxDc) maxDc = dc;
                    }
                    const startCol = Math.floor(1 + Math.random() * Math.max(1, COLS - maxDc - 2));

                    // Проверяем, чтобы фигура не перекрывалась с уже поставленными и не залезала на финиш
                    let canPlace = true;
                    for (const [dc, dr] of shape) {
                        const c = startCol + dc;
                        const cy = gridY + dr * TILE_SIZE;
                        if (c < 1 || c >= COLS - 1 || cy <= goalGridY) {
                            canPlace = false;
                            break;
                        }
                        if (occupiedCells.has(`${c}:${cy}`) || occupiedCells.has(`${c - 1}:${cy}`) || occupiedCells.has(`${c + 1}:${cy}`)) {
                            canPlace = false;
                            break;
                        }
                    }
                    if (!canPlace) continue;

                    const isFragileIsland = levelIdx > 3 && Math.random() < 0.30;
                    const topYByCol = new Map();

                    for (const [dc, dr] of shape) {
                        const c = startCol + dc;
                        const cy = gridY + dr * TILE_SIZE;
                        occupiedCells.add(`${c}:${cy}`);
                        this.blocks.push({
                            col: c, x: c * TILE_SIZE, y: cy, w: TILE_SIZE, h: TILE_SIZE,
                            type: isFragileIsland ? 'fragile' : 'natural',
                            hp: 1, maxHp: 1, scaleAnim: 1, inactive: false, standTimer: 0
                        });
                        const prevTop = topYByCol.get(c);
                        if (prevTop === undefined || cy < prevTop) topYByCol.set(c, cy);
                    }

                    const shapeCols = [...topYByCol.keys()];
                    let boltCol = null;
                    if (!isFragileIsland && levelIdx >= 3 && Math.random() < 0.24) {
                        const candidateCol = shapeCols[Math.floor(Math.random() * shapeCols.length)];
                        const boltY = topYByCol.get(candidateCol) - TILE_SIZE;
                        if (boltY > goalGridY && !occupiedCells.has(`${candidateCol}:${boltY}`)) {
                            boltCol = candidateCol;
                            occupiedCells.add(`${boltCol}:${boltY}`);
                            this.blocks.push({
                                col: boltCol, x: boltCol * TILE_SIZE, y: boltY, w: TILE_SIZE, h: TILE_SIZE,
                                type: 'lightning', hp: 1, maxHp: 1, scaleAnim: 1, inactive: false, standTimer: 0
                            });
                        }
                    }

                    const safeCols = shapeCols.filter(c => c !== boltCol);
                    if (safeCols.length > 0) {
                        const itemCol = safeCols[Math.floor(Math.random() * safeCols.length)];
                        const itemTopY = topYByCol.get(itemCol);
                        const itemX = (itemCol + 0.5) * TILE_SIZE;

                        if (Math.random() < 0.52) {
                            const rType = Math.random() < 0.5 ? 'fluff' : 'wood';
                            this.spawnItem(itemX, itemTopY - 22, rType, false, null, 2);
                        }
                        if (Math.random() < 0.14) {
                            const gearType = this.pickRandomGearType(itemTopY - 22);
                            this.spawnItem(itemX + 12, itemTopY - 22, gearType, false);
                        }
                        // Враг-жук на облаках: ходит влево-вправо и может упасть с края
                        if (levelIdx >= 2 && shapeCols.length >= 2 && Math.random() < 0.16) {
                            this.spawnBug((itemCol + 0.5) * TILE_SIZE - 14, itemTopY - 22);
                        }
                    }
                }
            }

            ROCKET_PART_DEFS.forEach(part => {
                const targetY = -(part.targetMeters * PIXELS_PER_METER);
                const gridY = Math.round(targetY / stepY) * stepY;
                const islandW = Math.random() < 0.5 ? 3 : 4;
                const startCol = Math.floor(3 + Math.random() * (COLS - islandW - 6));

                for (let c = startCol; c < startCol + islandW; c++) {
                    this.blocks = this.blocks.filter(b =>
                        !(b.col === c && (Math.abs(b.y - gridY) < TILE_SIZE * 0.8 || (b.type === 'lightning' && Math.abs(b.y - (gridY - TILE_SIZE)) < 4)))
                    );
                    this.blocks.push({
                        col: c, x: c * TILE_SIZE, y: gridY, w: TILE_SIZE, h: TILE_SIZE,
                        type: 'natural', hp: 1, maxHp: 1, scaleAnim: 1, inactive: false, standTimer: 0
                    });
                }

                const partX = (startCol + islandW / 2) * TILE_SIZE;
                this.spawnItem(partX, gridY - 28, 'rocket_part', false, part);
            });

            for (let c = 6; c <= 13; c++) {
                this.blocks.push({
                    col: c, x: c * TILE_SIZE, y: goalGridY, w: TILE_SIZE, h: TILE_SIZE,
                    type: 'goal', hp: 999, maxHp: 999, scaleAnim: 1, inactive: false, standTimer: 0
                });
            }

            this.snapCameraToPlayer();
            this.updateHUD();
        }

        get50mBucket(y) {
            const meters = Math.max(0, (GROUND_Y - y) / PIXELS_PER_METER);
            return Math.floor(meters / 50);
        }

        pickRandomGearType(y) {
            const bucket = this.get50mBucket(y);
            const shieldsInBucket = this.shieldSpawnsByBucket[bucket] || 0;
            const bootsInBucket = this.bootsSpawnsByBucket[bucket] || 0;
            const allowShield = shieldsInBucket < MAX_SHIELDS_PER_50M;
            const allowBoots = bootsInBucket < MAX_BOOTS_PER_50M;

            const gearEntries = Object.values(window.ITEM_REGISTRY).filter(d => {
                if (!d.isGear) return false;
                if (d.id === 'shield' && !allowShield) return false;
                if (d.id === 'cloud_boots' && !allowBoots) return false;
                return true;
            });
            const totalW = gearEntries.reduce((acc, g) => acc + (g.spawnWeight || 40), 0);
            let roll = Math.random() * totalW;
            let chosenGear = gearEntries[0]?.id || 'parachute';
            for (const g of gearEntries) {
                roll -= (g.spawnWeight || 40);
                if (roll <= 0) {
                    chosenGear = g.id;
                    break;
                }
            }
            if (chosenGear === 'shield') {
                this.shieldSpawnsByBucket[bucket] = shieldsInBucket + 1;
            } else if (chosenGear === 'cloud_boots') {
                this.bootsSpawnsByBucket[bucket] = bootsInBucket + 1;
            }
            return chosenGear;
        }

        spawnBug(x, y) {
            const speed = 27.5 + Math.random() * 12.5;
            this.bugs.push({
                x, y, w: 28, h: 22,
                vx: (Math.random() < 0.5 ? -1 : 1) * speed,
                vy: 0,
                speed,
                dirTimer: 1.0 + Math.random() * 1.8
            });
        }

        spawnCloudUnderBoots() {
            const pCenterX = this.player.x + this.player.w / 2;
            const col = Phaser.Math.Clamp(Math.floor(pCenterX / TILE_SIZE), 0, COLS - 1);
            const targetY = Math.round(this.player.y + this.player.h);
            if (targetY >= GROUND_Y - 8 || targetY <= GOAL_Y) return false;

            const targetX = col * TILE_SIZE;
            const occupied = this.blocks.some(b =>
                !b.inactive &&
                Math.abs(b.x - targetX) < TILE_SIZE * 0.7 &&
                Math.abs(b.y - targetY) < TILE_SIZE * 0.7
            );
            if (!occupied) {
                this.blocks.push({
                    col, x: targetX, y: targetY, w: TILE_SIZE, h: TILE_SIZE,
                    type: 'normal', hp: 1, maxHp: 1, scaleAnim: 0.25, inactive: false, standTimer: 0
                });
                this.playSfx('place');
                this.createParticles(targetX + TILE_SIZE / 2, targetY + TILE_SIZE / 2, 0x7dd3fc, 10);
                return true;
            }
            return false;
        }

        spawnItem(x, y, type, drifting = false, rocketMeta = null, amount = 1) {
            this.items.push({
                x, y, baseY: y, type, rocketMeta, amount, drifting,
                vx: drifting ? (Math.random() < 0.5 ? 45 : -45) : 0,
                bobOffset: Math.random() * Math.PI * 2,
                collected: false
            });
        }

        spawnSlidingCloudIsland(gridY) {
            const islandLen = Math.random() < 0.5 ? 3 : 4;
            const fromLeft = Math.random() < 0.5;
            const targetStartCol = fromLeft
                ? Math.floor(1 + Math.random() * 5)
                : Math.floor(COLS - islandLen - 1 - Math.random() * 5);
            const startOffsetX = fromLeft ? -islandLen * TILE_SIZE - 16 : WORLD_WIDTH + 16;

            for (let i = 0; i < islandLen; i++) {
                const col = targetStartCol + i;
                const occupied = this.blocks.some(b => Math.abs(b.y - gridY) < 6 && Math.abs((b.targetX !== undefined ? b.targetX : b.x) - col * TILE_SIZE) < TILE_SIZE * 0.7);
                if (occupied) continue;

                this.blocks.push({
                    col, x: startOffsetX + i * TILE_SIZE, y: gridY, w: TILE_SIZE, h: TILE_SIZE,
                    type: 'natural', hp: 1, maxHp: 1, scaleAnim: 1, inactive: true,
                    targetX: col * TILE_SIZE, slideSpeed: 135, standTimer: 0
                });
            }
        }

        manageCloudLines() {
            const stepY = TILE_SIZE * 2;
            const minCheckY = Math.max(GOAL_Y + stepY, this.player.y - 520);
            const maxCheckY = Math.min(-stepY, this.player.y + 320);

            for (let gridY = -stepY; gridY >= GOAL_Y + stepY; gridY -= stepY) {
                if (gridY < minCheckY || gridY > maxCheckY) continue;

                let countOnLine = 0;
                for (let i = 0; i < this.blocks.length; i++) {
                    if (Math.abs(this.blocks[i].y - gridY) <= TILE_SIZE * 0.45) countOnLine++;
                }

                if (countOnLine < 3) {
                    const lastSpawn = this.levelRefillCooldowns[gridY] || 0;
                    if (this.worldTime - lastSpawn >= 2.2) {
                        this.levelRefillCooldowns[gridY] = this.worldTime;
                        this.spawnSlidingCloudIsland(gridY);
                    }
                }
            }
        }

        syncCarriedCloud(preferredType = 'normal') {
            if (!this.player) return;
            if (this.inventory.normal > 0) {
                if (!this.player.carryingCloud) {
                    this.player.carryingCloud = { type: preferredType };
                }
            } else {
                this.player.carryingCloud = null;
            }
        }

        checkAutoCraft() {
            let craftedAny = false;
            while (this.resources.fluff >= 1 && this.resources.wood >= 1) {
                this.resources.fluff -= 1;
                this.resources.wood -= 1;
                this.inventory.normal += 1;
                craftedAny = true;
            }
            if (craftedAny) {
                this.syncCarriedCloud('normal');
                this.playSfx('craft');
                this.triggerHaptic('medium');
                this.addFloatingText(this.player.x + this.player.w / 2, this.player.y - 24, '+⬜ Облако готово!', '#38bdf8');
                this.createParticles(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, 0x38bdf8, 14);
            }
        }

        getBuildTargetCell() {
            const pCenterX = this.player.x + this.player.w / 2;
            const pBottomY = this.player.y + this.player.h;
            const baseCol = Math.floor(pCenterX / TILE_SIZE);
            const feetGridY = this.player.onGround
                ? Math.round(pBottomY / TILE_SIZE) * TILE_SIZE
                : Math.floor((pBottomY + TILE_SIZE * 0.35) / TILE_SIZE) * TILE_SIZE;
            return { col: baseCol + this.player.facing, y: feetGridY - TILE_SIZE };
        }

        getFrontBodyPickupBlock() {
            const pCenterX = this.player.x + this.player.w / 2;
            const pBottomY = this.player.y + this.player.h;
            const baseCol = Math.floor(pCenterX / TILE_SIZE);
            const targetCol = baseCol + this.player.facing;
            if (targetCol < 0 || targetCol >= COLS) return null;

            const feetGridY = this.player.onGround
                ? Math.round(pBottomY / TILE_SIZE) * TILE_SIZE
                : Math.floor((pBottomY + TILE_SIZE * 0.35) / TILE_SIZE) * TILE_SIZE;
            const isPickable = (b) => !b.inactive && (b.type === 'normal' || b.type === 'natural');
            const frontX = targetCol * TILE_SIZE;
            const bodyY = feetGridY - TILE_SIZE;

            let block = this.blocks.find(b =>
                isPickable(b) &&
                Math.abs(b.x - frontX) < TILE_SIZE * 0.65 &&
                Math.abs(b.y - bodyY) < TILE_SIZE * 0.65
            );
            if (block) return block;

            // Если игрок чуть зашёл на клетку с блоком на уровне тела
            const selfX = baseCol * TILE_SIZE;
            block = this.blocks.find(b =>
                isPickable(b) &&
                Math.abs(b.x - selfX) < TILE_SIZE * 0.65 &&
                Math.abs(b.y - bodyY) < TILE_SIZE * 0.65
            );
            return block || null;
        }

        getDiagonalPickupBlock() {
            const pCenterX = this.player.x + this.player.w / 2;
            const pBottomY = this.player.y + this.player.h;
            const baseCol = Math.floor(pCenterX / TILE_SIZE);
            const targetCol = baseCol + this.player.facing;
            if (targetCol < 0 || targetCol >= COLS) return null;

            const feetGridY = this.player.onGround
                ? Math.round(pBottomY / TILE_SIZE) * TILE_SIZE
                : Math.floor((pBottomY + TILE_SIZE * 0.35) / TILE_SIZE) * TILE_SIZE;
            const isPickable = (b) => !b.inactive && (b.type === 'normal' || b.type === 'natural');
            const frontX = targetCol * TILE_SIZE;

            return this.blocks.find(b =>
                isPickable(b) &&
                Math.abs(b.x - frontX) < TILE_SIZE * 0.65 &&
                Math.abs(b.y - feetGridY) < TILE_SIZE * 0.65
            ) || null;
        }

        getPickupTargetBlock() {
            return this.getFrontBodyPickupBlock() || this.getDiagonalPickupBlock();
        }

        tryAction() {
            if (this.gameState !== 'playing') return;

            // Умная кнопка: если прямо перед лицом есть облако — всегда подбираем (+1 к блокам)
            const frontBlock = this.getFrontBodyPickupBlock();
            if (frontBlock) {
                this.tryPickupCloud(frontBlock);
                return;
            }

            // Если перед лицом пусто и есть блоки в руках/запасе — ставим блок (-1)
            if (this.inventory.normal > 0 && this.player.carryingCloud) {
                this.tryPlaceCarriedCloud();
                return;
            }

            // Если блоков нет — пробуем подобрать снизу-впереди под углом
            const diagBlock = this.getDiagonalPickupBlock();
            if (diagBlock) {
                this.tryPickupCloud(diagBlock);
                return;
            }

            this.addFloatingText(this.player.x + this.player.w / 2, this.player.y - 16, 'Рядом нет облака', '#94a3b8');
        }

        tryPickupCloud(targetBlock = null) {
            const block = targetBlock || this.getPickupTargetBlock();
            if (!block) {
                this.addFloatingText(this.player.x + this.player.w / 2, this.player.y - 16, 'Рядом нет облака', '#94a3b8');
                return;
            }

            const idx = this.blocks.indexOf(block);
            if (idx !== -1) this.blocks.splice(idx, 1);

            this.inventory.normal += 1;
            this.player.carryingCloud = { type: block.type };
            this.playSfx('collect');
            this.triggerHaptic('light');
            this.createParticles(block.x + TILE_SIZE / 2, block.y + TILE_SIZE / 2, 0xe0f2fe, 10);
            this.addFloatingText(block.x + TILE_SIZE / 2, block.y, `+1 ⬜ (${this.inventory.normal})`, '#7dd3fc');
        }

        tryPlaceCarriedCloud() {
            if (!this.player.carryingCloud || this.inventory.normal <= 0) return;

            const target = this.getBuildTargetCell();
            if (target.col < 0 || target.col >= COLS || target.y >= GROUND_Y || target.y < GOAL_Y - TILE_SIZE) {
                this.addFloatingText(this.player.x + this.player.w / 2, this.player.y - 18, 'Здесь нельзя поставить', '#f87171');
                this.triggerHaptic('error');
                return;
            }

            const targetX = target.col * TILE_SIZE;
            const targetY = target.y;

            const occupied = this.blocks.some(b => !b.inactive && Math.abs(b.x - targetX) < TILE_SIZE * 0.8 && Math.abs(b.y - targetY) < TILE_SIZE * 0.8);
            if (occupied) {
                this.addFloatingText(targetX + TILE_SIZE / 2, targetY - 6, 'Клетка занята', '#cbd5e1');
                this.triggerHaptic('error');
                return;
            }

            const cloudType = this.player.carryingCloud.type || 'normal';
            this.inventory.normal = Math.max(0, this.inventory.normal - 1);
            this.player.carryingCloud = this.inventory.normal > 0 ? { type: 'normal' } : null;

            this.blocks.push({
                col: target.col, x: targetX, y: targetY, w: TILE_SIZE, h: TILE_SIZE,
                type: cloudType, hp: 1, maxHp: 1, scaleAnim: 0.2, inactive: false, standTimer: 0
            });

            this.playSfx('place');
            this.triggerHaptic('light');
            this.createParticles(targetX + TILE_SIZE / 2, targetY + TILE_SIZE / 2, 0xe0f2fe, 10);
        }

        tryThrowCloud() {
            if (this.gameState !== 'playing') return;
            if (!this.player.carryingCloud || this.inventory.normal <= 0) {
                this.addFloatingText(this.player.x + this.player.w / 2, this.player.y - 16, 'Нет блока для броска', '#94a3b8');
                this.triggerHaptic('error');
                return;
            }

            const thrownType = this.player.carryingCloud.type || 'normal';
            this.inventory.normal = Math.max(0, this.inventory.normal - 1);
            this.player.carryingCloud = this.inventory.normal > 0 ? { type: 'normal' } : null;

            const cx = this.player.x + this.player.w / 2;
            const size = 34;
            this.thrownBlocks.push({
                x: cx - size / 2 + this.player.facing * 10,
                y: this.player.y - size - 2,
                w: size,
                h: size,
                vx: this.player.facing * THROW_SPEED,
                type: thrownType
            });

            this.playSfx('jump');
            this.triggerHaptic('light');
            this.createParticles(cx, this.player.y - 14, 0xe0f2fe, 6);
        }

        executeJump() {
            const windImmune = this.player.hasShield || this.player.cloudBootsJumps > 0;
            const windJumpMult = (this.wind && this.wind.active && !windImmune) ? 0.92 : 1.0;
            this.player.vy = JUMP_VELOCITY * windJumpMult;
            this.player.onGround = false;
            this.player.coyoteTimer = 0;
            this.player.jumpBufferTimer = 0;
            this.player.jumpedSinceGround = true;
            this.player.bootsCloudSpawnedThisFall = false;
            this.player.parachuteDeployed = false;
            this.playSfx('jump');
            this.triggerHaptic('light');
            this.createParticles(this.player.x + this.player.w / 2, this.player.y + this.player.h, 0xffffff, 6);
        }

        tryJump() {
            if (this.gameState !== 'playing') return;
            if (this.player.onGround || this.player.coyoteTimer > 0) {
                this.executeJump();
            } else {
                this.player.jumpBufferTimer = JUMP_BUFFER_TIME;
            }
        }

        updateHUD() {
            const currentMeters = Math.max(0, Math.min(GOAL_METERS, Math.round((GROUND_Y - (this.player.y + this.player.h)) / PIXELS_PER_METER)));
            const partsCount = this.collectedRocketParts.length;
            const c = this.hudCache;

            if (c.hp !== this.player.hp) {
                c.hp = this.player.hp;
                const hc = document.getElementById('heartsContainer');
                hc.innerHTML = '';
                for (let i = 0; i < this.player.maxHp; i++) {
                    const span = document.createElement('span');
                    span.textContent = i < this.player.hp ? '❤️' : '🖤';
                    span.className = 'text-xs sm:text-base transition-transform';
                    hc.appendChild(span);
                }
            }

            if (c.meters !== currentMeters) {
                c.meters = currentMeters;
                document.getElementById('altitudeText').textContent = `${currentMeters} / ${GOAL_METERS} м`;
            }

            if (c.parts !== partsCount) {
                c.parts = partsCount;
                document.getElementById('rocketPartsText').textContent = `🚀 ${partsCount}/6`;
            }

            if (c.parachute !== this.player.hasParachute) {
                c.parachute = this.player.hasParachute;
                document.getElementById('badgeParachute').className = this.player.hasParachute
                    ? 'px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg border text-[10px] sm:text-xs font-bold flex items-center gap-1 transition-all opacity-100 border-emerald-400 bg-emerald-500/25 text-emerald-200 shadow-sm'
                    : 'px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg border text-[10px] sm:text-xs font-bold flex items-center gap-1 transition-all opacity-35 border-white/15 bg-slate-800/60 text-slate-400';
            }

            const shieldSecs = this.player.hasShield ? Math.max(1, Math.ceil(this.player.shieldTimer)) : 0;
            if (c.shieldSecs !== shieldSecs) {
                c.shieldSecs = shieldSecs;
                const badge = document.getElementById('badgeShield');
                const txt = document.getElementById('shieldTimerText');
                badge.className = shieldSecs > 0
                    ? 'px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg border text-[10px] sm:text-xs font-bold flex items-center gap-1 transition-all opacity-100 border-sky-400 bg-sky-500/25 text-sky-200 shadow-sm'
                    : 'px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg border text-[10px] sm:text-xs font-bold flex items-center gap-1 transition-all opacity-35 border-white/15 bg-slate-800/60 text-slate-400';
                if (txt) {
                    txt.textContent = shieldSecs > 0 ? `${shieldSecs}с` : 'Щит';
                    txt.classList.toggle('hidden', shieldSecs <= 0);
                    txt.classList.toggle('md:inline', shieldSecs <= 0);
                }
            }

            const bootsJumps = Math.max(0, this.player.cloudBootsJumps || 0);
            if (c.bootsJumps !== bootsJumps) {
                c.bootsJumps = bootsJumps;
                const badge = document.getElementById('badgeBoots');
                const txt = document.getElementById('bootsTimerText');
                if (badge) {
                    badge.className = bootsJumps > 0
                        ? 'px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg border text-[10px] sm:text-xs font-bold flex items-center gap-1 transition-all opacity-100 border-amber-400 bg-amber-500/25 text-amber-200 shadow-sm'
                        : 'px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg border text-[10px] sm:text-xs font-bold flex items-center gap-1 transition-all opacity-35 border-white/15 bg-slate-800/60 text-slate-400';
                }
                if (txt) {
                    txt.textContent = bootsJumps > 0 ? `${bootsJumps} пр.` : 'Ботинки';
                    txt.classList.toggle('hidden', bootsJumps <= 0);
                    txt.classList.toggle('md:inline', bootsJumps <= 0);
                }
            }

            if (c.fluff !== this.resources.fluff) {
                c.fluff = this.resources.fluff;
                document.getElementById('resFluff').textContent = this.resources.fluff;
            }
            if (c.wood !== this.resources.wood) {
                c.wood = this.resources.wood;
                document.getElementById('resWood').textContent = this.resources.wood;
            }
            if (c.normal !== this.inventory.normal) {
                c.normal = this.inventory.normal;
                document.getElementById('invNormal').textContent = this.inventory.normal;
            }

            const throwDisabled = !(this.inventory.normal > 0 && this.player.carryingCloud);
            if (c.throwDisabled !== throwDisabled) {
                c.throwDisabled = throwDisabled;
                const btnThrow = document.getElementById('mThrow');
                if (btnThrow) btnThrow.classList.toggle('is-disabled', throwDisabled);
            }

            const frontPickup = this.getFrontBodyPickupBlock();
            const actionMode = frontPickup
                ? 'pickup'
                : (this.inventory.normal > 0 && this.player.carryingCloud ? 'place' : 'pickup');
            if (c.carrying !== actionMode) {
                c.carrying = actionMode;
                const isPlace = actionMode === 'place';
                const btn = document.getElementById('mAction');
                const icon = document.getElementById('mActionIcon');
                const label = document.getElementById('mActionLabel');
                if (btn && icon && label) {
                    btn.classList.toggle('is-carrying', isPlace);
                    icon.textContent = isPlace ? '⬜' : '✋';
                    label.textContent = isPlace ? 'Поставить' : 'Взять';
                }
            }
        }

        showDangerBanner(text) {
            document.getElementById('dangerBannerText').textContent = text;
            document.getElementById('dangerBanner').classList.remove('hidden');
            this.dangerBannerTimer = 2.6;
        }

        createParticles(x, y, colorHex, count = 8) {
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 40 + Math.random() * 140;
                this.particles.push({
                    x, y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - 40,
                    size: 3 + Math.random() * 4,
                    color: colorHex,
                    alpha: 1,
                    life: 0.4 + Math.random() * 0.35
                });
            }
        }

        addFloatingText(x, y, text, color = '#ffffff') {
            this.floatingTexts.push({ x, y, text, color, alpha: 1, life: 1.25 });
        }

        spawnFallingStar(targetX = null, speedMult = 1) {
            const cam = this.cameras.main;
            const x = targetX !== null ? targetX : (24 + Math.random() * (WORLD_WIDTH - 48));
            const startY = cam.worldView.y - 70;
            const currentMeters = Math.max(0, (GROUND_Y - (this.player.y + this.player.h)) / PIXELS_PER_METER);
            const heightFactor = 1 + (currentMeters / GOAL_METERS) * 0.65;

            this.fallingStars.push({
                x, y: startY,
                vx: (Math.random() - 0.5) * 45,
                vy: (340 + Math.random() * 140) * heightFactor * speedMult,
                radius: 13, warningTimer: 0.72, trail: []
            });
        }

        spawnBigMeteor() {
            const cam = this.cameras.main;
            const widthPx = TILE_SIZE * 2;
            const startCol = Math.floor(1 + Math.random() * (COLS - 3));
            this.meteors.push({
                x: startCol * TILE_SIZE, y: cam.worldView.y - 90,
                w: widthPx, h: widthPx, vy: 420, warningTimer: 1.15, trail: []
            });
        }

        spawnAirplane(targetY) {
            const fromLeft = Math.random() < 0.5;
            this.airplanes.push({
                x: fromLeft ? -90 : WORLD_WIDTH + 90,
                y: targetY, w: 68, h: 26,
                vx: fromLeft ? 290 : -290,
                dir: fromLeft ? 1 : -1,
                willExplode: Math.random() < 0.45,
                explodeX: WORLD_WIDTH * (0.22 + Math.random() * 0.56),
                smokeTimer: 0
            });
        }

        explodeAirplane(plane) {
            const cx = plane.x + plane.w / 2;
            const cy = plane.y + plane.h / 2;
            this.screenShake = 11;
            this.playSfx('hit');
            this.triggerHaptic('heavy');
            this.createParticles(cx, cy, 0xf97316, 24);
            this.createParticles(cx, cy, 0xfde047, 16);
            this.addFloatingText(cx, cy - 16, '💥 Взрыв! Выпали ресурсы!', '#fb923c');

            ['fluff', 'wood', 'fluff'].forEach((dropType, idx) => {
                this.items.push({
                    x: cx + (idx - 1) * 26, y: cy, baseY: cy,
                    type: dropType, rocketMeta: null, amount: 2,
                    drifting: true, vx: (idx - 1) * 55 + (Math.random() - 0.5) * 25,
                    bobOffset: Math.random() * Math.PI * 2, collected: false
                });
            });
        }

        damagePlayer(sourceX, reasonText = 'Удар!') {
            if (this.player.invulnTimer > 0) return;

            if (this.player.hasShield) {
                this.player.hasShield = false;
                this.player.shieldTimer = 0;
                this.player.invulnTimer = 1.2;
                this.playSfx('shield');
                this.triggerHaptic('medium');
                this.createParticles(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, 0x38bdf8, 22);
                this.addFloatingText(this.player.x + this.player.w / 2, this.player.y - 16, '🛡️ Щит спас от удара!', '#38bdf8');
                return;
            }

            this.player.hp--;
            this.player.invulnTimer = 1.5;
            this.screenShake = 10;
            this.playSfx('hit');
            this.triggerHaptic('error');
            this.createParticles(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, 0xef4444, 18);
            this.addFloatingText(this.player.x + this.player.w / 2, this.player.y - 14, `💔 ${reasonText}`, '#f87171');

            if (sourceX !== null) {
                this.player.vy = -260;
                this.player.vx = (this.player.x + this.player.w / 2 < sourceX) ? -210 : 210;
            }

            this.updateHUD();
            if (this.player.hp <= 0) this.endGame(false, 'Скафандр получил критические повреждения!');
        }

        endGame(isWin, customMessage = '') {
            this.gameState = isWin ? 'win' : 'gameover';
            const currentMeters = Math.max(0, Math.round((GROUND_Y - (this.player.y + this.player.h)) / PIXELS_PER_METER));
            const { list, currentId } = window.recordScore(currentMeters, this.collectedRocketParts.length, isWin);

            document.getElementById('modalRules').classList.add('hidden');
            window.renderScoreboard(list, currentId, currentMeters);
            document.getElementById('btnShareTg').classList.remove('hidden');

            if (isWin) {
                this.playSfx('win');
                this.triggerHaptic('success');
                document.getElementById('modalIcon').textContent = '🚀🌌🏆';
                document.getElementById('modalTitle').textContent = 'Ракета собрана! Вы в космосе!';
                document.getElementById('modalDesc').innerHTML = `Космонавт достиг звёздного неба (<b>${currentMeters} м</b>) и собрал все <b>6 частей ракеты</b>!`;
                document.getElementById('btnStart').textContent = 'Новый полёт 🚀';
            } else {
                this.triggerHaptic('error');
                document.getElementById('modalIcon').textContent = '👨‍🚀💫';
                document.getElementById('modalTitle').textContent = 'Миссия прервана';
                document.getElementById('modalDesc').innerHTML = `${customMessage}<br>Высота: <b>${currentMeters} м</b> • Деталей ракеты: <b>${this.collectedRocketParts.length}/6</b>.`;
                document.getElementById('btnStart').textContent = 'Попробовать снова 🔄';
            }
            document.getElementById('overlayModal').classList.remove('hidden');
        }

        handleLanding() {
            if (this.player.parachuteDeployed) {
                this.player.hasParachute = false;
                this.player.parachuteDeployed = false;
                this.playSfx('collect');
                this.triggerHaptic('medium');
                this.addFloatingText(this.player.x + this.player.w / 2, this.player.y - 16, '🪂 Парашют спас от падения!', '#34d399');
                this.createParticles(this.player.x + this.player.w / 2, this.player.y + this.player.h, 0x34d399, 14);
                return;
            }
            if (this.player.maxFallVy > SAFE_FALL_VELOCITY) {
                this.damagePlayer(null, 'Сильный удар при падении с высоты!');
            }
        }

        collectItem(it) {
            const def = window.ITEM_REGISTRY[it.type];
            if (def && typeof def.onCollect === 'function') def.onCollect(this, it);
        }

        rectIntersect(a, b) {
            return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        }

        processActionsInLoop(dt) {
            const jumpJustDown =
                window.inputState.jumpPressed ||
                Phaser.Input.Keyboard.JustDown(this.keys.up) ||
                Phaser.Input.Keyboard.JustDown(this.keys.w);
            const actionJustDown =
                window.inputState.actionPressed ||
                Phaser.Input.Keyboard.JustDown(this.keys.e) ||
                Phaser.Input.Keyboard.JustDown(this.keys.space);
            const throwJustDown =
                window.inputState.throwPressed ||
                Phaser.Input.Keyboard.JustDown(this.keys.q) ||
                Phaser.Input.Keyboard.JustDown(this.keys.f);

            window.inputState.jumpPressed = false;
            window.inputState.actionPressed = false;
            window.inputState.throwPressed = false;

            if (jumpJustDown) {
                this.player.jumpBufferTimer = JUMP_BUFFER_TIME;
            } else if (this.player.jumpBufferTimer > 0) {
                this.player.jumpBufferTimer = Math.max(0, this.player.jumpBufferTimer - dt);
            }

            if (this.player.onGround) {
                this.player.coyoteTimer = COYOTE_TIME;
            } else if (this.player.coyoteTimer > 0) {
                this.player.coyoteTimer = Math.max(0, this.player.coyoteTimer - dt);
            }

            if (throwJustDown) {
                this.tryThrowCloud();
            }
            if (actionJustDown) {
                this.tryAction();
            }
            if (this.player.jumpBufferTimer > 0 && (this.player.onGround || this.player.coyoteTimer > 0)) {
                this.executeJump();
            }
        }

        update(time, delta) {
            if (this.gameState !== 'playing') return;
            const dt = Math.min(0.05, delta / 1000);
            this.worldTime += dt;
            const cam = this.cameras.main;

            if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 35);
            if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);

            if (this.player.hasShield) {
                this.player.shieldTimer = Math.max(0, this.player.shieldTimer - dt);
                if (this.player.shieldTimer <= 0) {
                    this.player.hasShield = false;
                    this.addFloatingText(this.player.x + this.player.w / 2, this.player.y - 16, '🛡️ Щит разрядился', '#94a3b8');
                }
            }

            if (this.dangerBannerTimer > 0) {
                this.dangerBannerTimer -= dt;
                if (this.dangerBannerTimer <= 0) document.getElementById('dangerBanner').classList.add('hidden');
            }

            // Единый опрос действий и таймеров прыжка внутри игрового цикла
            this.processActionsInLoop(dt);

            const rawMeters = Math.max(0, (GROUND_Y - (this.player.y + this.player.h)) / PIXELS_PER_METER);
            const virtualMeters = Math.min(GOAL_METERS, rawMeters + this.altitudeLoopBonus);

            this.eventDirector.updateAll(dt, virtualMeters, rawMeters);
            this.manageCloudLines();

            for (let i = 0; i < this.blocks.length; i++) {
                const b = this.blocks[i];
                if (b.scaleAnim < 1) b.scaleAnim = Math.min(1, b.scaleAnim + dt * 5);
                if (b.inactive && b.targetX !== undefined) {
                    const diff = b.targetX - b.x;
                    const step = (b.slideSpeed || 135) * dt;
                    if (Math.abs(diff) <= step) {
                        b.x = b.targetX;
                        b.inactive = false;
                        b.scaleAnim = 0.85;
                        this.createParticles(b.x + TILE_SIZE / 2, b.y + TILE_SIZE / 2, 0xbae6fd, 5);
                    } else {
                        b.x += Math.sign(diff) * step;
                    }
                }
            }

            const leftDown = window.inputState.left || this.keys.left.isDown || this.keys.a.isDown;
            const rightDown = window.inputState.right || this.keys.right.isDown || this.keys.d.isDown;
            const jumpHeld = window.inputState.jumpHeld || this.keys.up.isDown || this.keys.w.isDown;
            const windPush = window.EVENT_REGISTRY.highAltitudeWind.getHorizontalForce(this);

            let targetMoveVx = 0;
            if (leftDown && !rightDown) {
                targetMoveVx = -MOVE_SPEED;
                this.player.facing = -1;
                if (this.player.onGround) this.player.walkFrame += dt * 14;
            } else if (rightDown && !leftDown) {
                targetMoveVx = MOVE_SPEED;
                this.player.facing = 1;
                if (this.player.onGround) this.player.walkFrame += dt * 14;
            } else if (this.player.onGround) {
                this.player.walkFrame = 0;
            }

            const accel = this.player.onGround ? 5000 : 3800;
            const desiredVx = targetMoveVx + windPush;
            const diffVx = desiredVx - this.player.vx;
            const maxStepVx = accel * dt;
            if (Math.abs(diffVx) <= maxStepVx) {
                this.player.vx = desiredVx;
            } else {
                this.player.vx += Math.sign(diffVx) * maxStepVx;
            }

            // Парашют раскрывается ровно в тот момент, когда скорость падения уже приведёт к урону (> SAFE_FALL_VELOCITY)
            if (!this.player.onGround && this.player.vy > SAFE_FALL_VELOCITY && this.player.hasParachute) {
                this.player.parachuteDeployed = true;
            }

            const prevVy = this.player.vy;
            if (this.player.parachuteDeployed) {
                this.player.vy += GRAVITY * 0.25 * dt;
                if (this.player.vy > 210) this.player.vy = 210;
            } else {
                let gravMult = 1.0;
                // Короткий тап уверенно допрыгивает до следующего яруса (~100 px > 88 px), удержание даёт полный прыжок (~140 px)
                if (this.player.vy < -220 && !jumpHeld) {
                    gravMult = 1.45;
                } else if (!this.player.onGround && Math.abs(this.player.vy) < 95) {
                    gravMult = 0.78;
                }
                this.player.vy += GRAVITY * gravMult * dt;
                if (this.player.vy > 1150) this.player.vy = 1150;
            }

            // Облачные ботинки (5 прыжков): в верхней точке прыжка создают облако прямо под ногами без падения
            if (
                this.player.cloudBootsJumps > 0 &&
                !this.player.onGround &&
                this.player.jumpedSinceGround &&
                !this.player.bootsCloudSpawnedThisFall &&
                prevVy <= 0 &&
                this.player.vy >= 0
            ) {
                this.player.bootsCloudSpawnedThisFall = true;
                if (this.spawnCloudUnderBoots()) {
                    this.player.cloudBootsJumps = Math.max(0, this.player.cloudBootsJumps - 1);
                    if (this.player.cloudBootsJumps <= 0) {
                        this.addFloatingText(this.player.x + this.player.w / 2, this.player.y - 18, '🥾 Ботинки разрядились', '#94a3b8');
                    }
                }
            }

            if (!this.player.onGround && this.player.vy > this.player.maxFallVy) {
                this.player.maxFallVy = this.player.vy;
            }

            const prevX = this.player.x;
            this.player.x += this.player.vx * dt;
            if (this.player.x < 0) this.player.x = 0;
            if (this.player.x + this.player.w > WORLD_WIDTH) this.player.x = WORLD_WIDTH - this.player.w;

            // При ходьбе/нахождении сбоку блок твёрдый по X; при прыжке вверх (vy < 0) не цепляется
            if (this.player.vy >= 0) {
                for (let i = 0; i < this.blocks.length; i++) {
                    const b = this.blocks[i];
                    if (b.inactive || b.type === 'lightning') continue;
                    const verticalOverlap = (this.player.y + this.player.h) > (b.y + 8) && this.player.y < (b.y + b.h - 4);
                    if (!verticalOverlap) continue;
                    if (this.rectIntersect(this.player, b)) {
                        if (prevX + this.player.w <= b.x + 2) {
                            this.player.x = b.x - this.player.w;
                            this.player.vx = 0;
                        } else if (prevX >= b.x + b.w - 2) {
                            this.player.x = b.x + b.w;
                            this.player.vx = 0;
                        }
                    }
                }
            }

            const wasOnGround = this.player.onGround;
            const prevBottom = this.player.y + this.player.h;
            this.player.y += this.player.vy * dt;
            const nextBottom = this.player.y + this.player.h;
            this.player.onGround = false;

            if (nextBottom >= GROUND_Y) {
                this.player.y = GROUND_Y - this.player.h;
                if (!wasOnGround) this.handleLanding();
                this.player.vy = 0;
                this.player.maxFallVy = 0;
                this.player.parachuteDeployed = false;
                this.player.jumpedSinceGround = false;
                this.player.bootsCloudSpawnedThisFall = false;
                this.player.onGround = true;
            }

            // Платформы в стиле Chip & Dale: проницаемы снизу и сбоку, приземление только сверху при vy >= 0
            const hurtBox = { x: this.player.x + 4, y: this.player.y + 4, w: this.player.w - 8, h: this.player.h - 6 };
            let landedBlock = null;

            for (let i = 0; i < this.blocks.length; i++) {
                const b = this.blocks[i];
                if (b.inactive) continue;

                if (b.type === 'lightning') {
                    if (this.rectIntersect(hurtBox, b)) {
                        this.damagePlayer(b.x + b.w / 2, 'Удар молнии ⚡!');
                    }
                    continue;
                }

                if (this.player.vy >= 0) {
                    const overlapX = (this.player.x + this.player.w) > b.x && this.player.x < (b.x + b.w);
                    if (overlapX && prevBottom <= b.y + 8 && nextBottom >= b.y) {
                        if (!landedBlock || b.y < landedBlock.y) {
                            landedBlock = b;
                        }
                    }
                }
            }

            if (landedBlock) {
                this.player.y = landedBlock.y - this.player.h;
                if (!wasOnGround) this.handleLanding();
                this.player.vy = 0;
                this.player.maxFallVy = 0;
                this.player.parachuteDeployed = false;
                this.player.jumpedSinceGround = false;
                this.player.bootsCloudSpawnedThisFall = false;
                this.player.onGround = true;

                if (landedBlock.type === 'goal') {
                    if (this.collectedRocketParts.length >= ROCKET_PART_DEFS.length) {
                        this.endGame(true);
                        return;
                    } else {
                        const missing = ROCKET_PART_DEFS.length - this.collectedRocketParts.length;
                        this.altitudeLoopBonus = GOAL_METERS;
                        this.lastSkyProgress = -1;
                        this.player.x = WORLD_WIDTH / 2 - this.player.w / 2;
                        this.player.y = GROUND_Y - this.player.h;
                        this.player.vx = 0;
                        this.player.vy = 0;
                        this.player.maxFallVy = 0;
                        this.player.onGround = true;
                        this.player.coyoteTimer = COYOTE_TIME;
                        this.player.jumpBufferTimer = 0;
                        this.player.parachuteDeployed = false;
                        this.player.carryingCloud = this.inventory.normal > 0 ? { type: 'normal' } : null;
                        this.sameHeightAnchorY = this.player.y;
                        this.sameHeightTimer = 0;
                        this.verticalAnchorX = this.player.x + this.player.w / 2;
                        this.verticalMoveTimer = 0;

                        this.playSfx('shield');
                        this.triggerHaptic('warning');
                        this.createParticles(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, 0x38bdf8, 22);
                        this.addFloatingText(this.player.x + this.player.w / 2, this.player.y - 20, `🔄 Возврат на старт! Осталось ракет: ${missing}/6`, '#fde047');
                        this.showDangerBanner(`🚀 Не хватает ${missing} ч. ракеты! Возврат на старт (уровень высоты сохранён)`);
                        this.snapCameraToPlayer();
                        this.updateHUD();
                        return;
                    }
                }
            }

            // Если приземлились и уже нажат буфер прыжка — прыгаем сразу в этом же кадре
            if (this.player.onGround && this.player.jumpBufferTimer > 0) {
                this.executeJump();
            }

            for (let i = this.blocks.length - 1; i >= 0; i--) {
                const b = this.blocks[i];
                if (b.type !== 'fragile' || b.inactive) continue;
                const isPlayerStanding = this.player.onGround &&
                    Math.abs((this.player.y + this.player.h) - b.y) <= 4 &&
                    (this.player.x + this.player.w - 3) > b.x &&
                    (this.player.x + 3) < (b.x + b.w);

                if (isPlayerStanding) {
                    b.standTimer = (b.standTimer || 0) + dt;
                    if (b.standTimer >= 2.0) {
                        this.createParticles(b.x + TILE_SIZE / 2, b.y + TILE_SIZE / 2, 0xcbd5e1, 14);
                        this.playSfx('burn');
                        this.triggerHaptic('light');
                        this.blocks.splice(i, 1);
                    }
                } else {
                    b.standTimer = Math.max(0, (b.standTimer || 0) - dt * 0.5);
                }
            }

            const pHeadX = this.player.x + this.player.w / 2;
            const pHeadY = this.player.y - 6;
            for (let i = this.items.length - 1; i >= 0; i--) {
                const it = this.items[i];
                const itemDef = window.ITEM_REGISTRY[it.type];

                if (it.drifting) {
                    it.x += it.vx * dt;
                    if (it.x < 28 || it.x > WORLD_WIDTH - 28) it.vx *= -1;
                }

                if (itemDef && itemDef.magnetizable) {
                    const dx = pHeadX - it.x;
                    const dy = pHeadY - it.y;
                    const dist = Math.hypot(dx, dy);
                    if (dist < 85 && dist > 1) {
                        const pullSpeed = 165 * (1 - dist / 85);
                        it.x += (dx / dist) * pullSpeed * dt;
                        it.y += (dy / dist) * pullSpeed * dt;
                    }
                }

                const itemBox = { x: it.x - 18, y: it.y - 18, w: 36, h: 36 };
                if (this.rectIntersect(this.player, itemBox)) {
                    this.collectItem(it);
                    this.items.splice(i, 1);
                }
            }

            this.driftItemTimer -= dt;
            if (this.driftItemTimer <= 0) {
                this.driftItemTimer = 3.2;
                const activeDriftingCount = this.items.filter(it => it.drifting && window.ITEM_REGISTRY[it.type]?.isResource).length;
                if (activeDriftingCount < 2) {
                    const spawnY = this.player.y - (80 + Math.random() * 240);
                    if (spawnY > GOAL_Y + 90 && spawnY < -60) {
                        const spawnX = 60 + Math.random() * (WORLD_WIDTH - 120);
                        if (Math.random() < 0.35) {
                            this.spawnItem(spawnX, spawnY, 'bundle', true, null, 3 + Math.floor(Math.random() * 3));
                        } else {
                            this.spawnItem(spawnX, spawnY, Math.random() < 0.5 ? 'fluff' : 'wood', true, null, Math.random() < 0.5 ? 2 : 3);
                        }
                    }
                }
            }

            this.gearSpawnTimer -= dt;
            if (this.gearSpawnTimer <= 0) {
                this.gearSpawnTimer = 9.5;
                const spawnY = this.player.y - (140 + Math.random() * 260);
                if (spawnY > GOAL_Y + 120 && spawnY < -100) {
                    const chosenGear = this.pickRandomGearType(spawnY);
                    this.spawnItem(80 + Math.random() * (WORLD_WIDTH - 160), spawnY, chosenGear, true);
                }
            }

            // Брошенные блоки: летят горизонтально и прилипают к встреченному блоку, либо пропадают за сценой
            for (let i = this.thrownBlocks.length - 1; i >= 0; i--) {
                const tb = this.thrownBlocks[i];
                tb.x += tb.vx * dt;

                if (tb.x + tb.w < 0 || tb.x > WORLD_WIDTH) {
                    this.createParticles(
                        Phaser.Math.Clamp(tb.x + tb.w / 2, 0, WORLD_WIDTH),
                        tb.y + tb.h / 2,
                        0xe0f2fe,
                        8
                    );
                    this.thrownBlocks.splice(i, 1);
                    continue;
                }

                let hitBlock = null;
                for (let j = 0; j < this.blocks.length; j++) {
                    const b = this.blocks[j];
                    if (b.inactive) continue;
                    if (this.rectIntersect(tb, b)) {
                        hitBlock = b;
                        break;
                    }
                }
                if (hitBlock) {
                    const hitCol = Math.round(hitBlock.x / TILE_SIZE);
                    const stickCol = tb.vx > 0 ? hitCol - 1 : hitCol + 1;
                    const stickX = stickCol * TILE_SIZE;
                    const stickY = hitBlock.y;
                    const cellOccupied = this.blocks.some(b =>
                        !b.inactive &&
                        Math.abs(b.x - stickX) < TILE_SIZE * 0.7 &&
                        Math.abs(b.y - stickY) < TILE_SIZE * 0.7
                    );

                    if (stickCol >= 0 && stickCol < COLS && stickY < GROUND_Y && !cellOccupied) {
                        this.blocks.push({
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

                    this.playSfx('place');
                    this.triggerHaptic('light');
                    this.createParticles(stickX + TILE_SIZE / 2, stickY + TILE_SIZE / 2, 0xe0f2fe, 12);
                    this.thrownBlocks.splice(i, 1);
                }
            }

            // Враги-жуки: ходят рандомно влево-вправо по облакам, падают с краёв и пропадают на земле
            const bugHurtBox = { x: this.player.x + 4, y: this.player.y + 4, w: this.player.w - 8, h: this.player.h - 6 };
            for (let i = this.bugs.length - 1; i >= 0; i--) {
                const bug = this.bugs[i];
                bug.dirTimer -= dt;
                if (bug.dirTimer <= 0) {
                    bug.dirTimer = 1.0 + Math.random() * 1.8;
                    bug.vx = (Math.random() < 0.5 ? -1 : 1) * bug.speed;
                }

                bug.x += bug.vx * dt;
                if (bug.x < 0) {
                    bug.x = 0;
                    bug.vx = Math.abs(bug.vx);
                } else if (bug.x + bug.w > WORLD_WIDTH) {
                    bug.x = WORLD_WIDTH - bug.w;
                    bug.vx = -Math.abs(bug.vx);
                }

                const prevBugBottom = bug.y + bug.h;
                bug.vy = Math.min(900, bug.vy + GRAVITY * dt);
                bug.y += bug.vy * dt;
                const nextBugBottom = bug.y + bug.h;

                if (nextBugBottom >= GROUND_Y) {
                    this.createParticles(bug.x + bug.w / 2, GROUND_Y - 6, 0xef4444, 10);
                    this.bugs.splice(i, 1);
                    continue;
                }

                let bugLanded = null;
                if (bug.vy >= 0) {
                    for (let j = 0; j < this.blocks.length; j++) {
                        const b = this.blocks[j];
                        if (b.inactive || b.type === 'lightning') continue;
                        const overlapX = (bug.x + bug.w) > b.x && bug.x < (b.x + b.w);
                        if (overlapX && prevBugBottom <= b.y + 8 && nextBugBottom >= b.y) {
                            if (!bugLanded || b.y < bugLanded.y) bugLanded = b;
                        }
                    }
                }
                if (bugLanded) {
                    bug.y = bugLanded.y - bug.h;
                    bug.vy = 0;
                }

                if (this.rectIntersect(bugHurtBox, bug)) {
                    this.damagePlayer(bug.x + bug.w / 2, 'Укус облачного жука 🪲!');
                }
            }

            for (let i = this.fallingStars.length - 1; i >= 0; i--) {
                const s = this.fallingStars[i];
                if (s.warningTimer > 0) {
                    s.warningTimer -= dt;
                    s.y = cam.worldView.y - 30;
                    continue;
                }
                s.x += s.vx * dt;
                s.y += s.vy * dt;
                s.trail.push({ x: s.x, y: s.y });
                if (s.trail.length > 8) s.trail.shift();

                const starRect = { x: s.x - s.radius, y: s.y - s.radius, w: s.radius * 2, h: s.radius * 2 };
                if (this.rectIntersect(starRect, this.player)) {
                    this.createParticles(s.x, s.y, 0xfacc15, 16);
                    this.damagePlayer(s.x, 'Попадание падающей звезды!');
                    this.fallingStars.splice(i, 1);
                    continue;
                }

                let hitBlock = false;
                for (let j = this.blocks.length - 1; j >= 0; j--) {
                    const b = this.blocks[j];
                    if (b.inactive) continue;
                    if (this.rectIntersect(starRect, b)) {
                        hitBlock = true;
                        this.createParticles(s.x, s.y, 0xfde047, 14);
                        if (b.type !== 'goal') {
                            this.blocks.splice(j, 1);
                            this.playSfx('burn');
                        }
                        break;
                    }
                }

                if (hitBlock || s.y >= GROUND_Y) {
                    if (s.y >= GROUND_Y) this.createParticles(s.x, GROUND_Y, 0xfb923c, 12);
                    this.fallingStars.splice(i, 1);
                }
            }

            for (let i = this.meteors.length - 1; i >= 0; i--) {
                const m = this.meteors[i];
                if (m.warningTimer > 0) {
                    m.warningTimer -= dt;
                    m.y = cam.worldView.y - 40;
                    continue;
                }
                m.y += m.vy * dt;
                m.trail.push({ x: m.x + m.w / 2, y: m.y + m.h / 2 });
                if (m.trail.length > 12) m.trail.shift();

                const meteorRect = { x: m.x + 4, y: m.y + 4, w: m.w - 8, h: m.h - 8 };
                if (this.rectIntersect(meteorRect, this.player)) {
                    this.createParticles(m.x + m.w / 2, m.y + m.h / 2, 0xef4444, 24);
                    this.damagePlayer(m.x + m.w / 2, 'Прямое попадание метеорита!');
                }

                for (let j = this.blocks.length - 1; j >= 0; j--) {
                    const b = this.blocks[j];
                    if (b.type === 'goal') continue;
                    if (this.rectIntersect(meteorRect, b)) {
                        this.createParticles(b.x + TILE_SIZE / 2, b.y + TILE_SIZE / 2, 0xf97316, 14);
                        this.blocks.splice(j, 1);
                    }
                }

                if (m.y >= GROUND_Y) {
                    this.screenShake = 14;
                    this.playSfx('burn');
                    this.createParticles(m.x + m.w / 2, GROUND_Y, 0xf97316, 28);
                    this.meteors.splice(i, 1);
                }
            }

            for (let i = this.airplanes.length - 1; i >= 0; i--) {
                const p = this.airplanes[i];
                p.x += p.vx * dt;
                if (p.willExplode) {
                    p.smokeTimer -= dt;
                    if (p.smokeTimer <= 0) {
                        p.smokeTimer = 0.08;
                        this.createParticles(p.x + p.w / 2, p.y + p.h / 2, 0x94a3b8, 2);
                    }
                    if ((p.dir === 1 && p.x >= p.explodeX) || (p.dir === -1 && p.x <= p.explodeX)) {
                        this.explodeAirplane(p);
                        this.airplanes.splice(i, 1);
                        continue;
                    }
                }
                const planeRect = { x: p.x + 6, y: p.y + 4, w: p.w - 12, h: p.h - 8 };
                if (this.rectIntersect(planeRect, this.player)) {
                    this.damagePlayer(p.x + p.w / 2, 'Столкновение с самолётом!');
                    this.airplanes.splice(i, 1);
                    continue;
                }
                if (p.x < -140 || p.x > WORLD_WIDTH + 140) this.airplanes.splice(i, 1);
            }

            for (let i = this.particles.length - 1; i >= 0; i--) {
                const pt = this.particles[i];
                pt.x += pt.vx * dt;
                pt.y += pt.vy * dt;
                pt.vy += 260 * dt;
                pt.life -= dt;
                pt.alpha = Math.max(0, pt.life * 1.6);
                if (pt.life <= 0) this.particles.splice(i, 1);
            }

            for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
                const ft = this.floatingTexts[i];
                ft.y -= 32 * dt;
                ft.life -= dt;
                ft.alpha = Math.max(0, ft.life);
                if (ft.life <= 0) this.floatingTexts.splice(i, 1);
            }

            // Плавное следование камеры через centerOn (корректно при любом zoom на мобильных)
            const target = this.computeTargetCameraCenter();
            const followLerp = Math.min(1, dt * 8);
            this.camCenter.x += (target.x - this.camCenter.x) * followLerp;
            this.camCenter.y += (target.y - this.camCenter.y) * followLerp;
            cam.centerOn(this.camCenter.x, this.camCenter.y);

            if (this.screenShake > 0) {
                cam.setFollowOffset((Math.random() - 0.5) * this.screenShake, (Math.random() - 0.5) * this.screenShake);
            } else {
                cam.setFollowOffset(0, 0);
            }

            this.updateHUD();
            this.renderScene();
        }

        lerpHexColor(hexA, hexB, t) {
            const rA = (hexA >> 16) & 255, gA = (hexA >> 8) & 255, bA = hexA & 255;
            const rB = (hexB >> 16) & 255, gB = (hexB >> 8) & 255, bB = hexB & 255;
            return (Math.round(rA + (rB - rA) * t) << 16) | (Math.round(gA + (gB - gA) * t) << 8) | Math.round(bA + (bB - bA) * t);
        }

        drawSkyBackground() {
            if (!this.player) return;
            const cam = this.cameras.main;
            const zoom = cam.zoom || 1;
            const viewW = Math.max(1, cam.width || this.scale.width || 600);
            const viewH = Math.max(1, cam.height || this.scale.height || 400);
            const worldView = cam.worldView;

            const rawMeters = Math.max(0, (GROUND_Y - (this.player.y + this.player.h)) / PIXELS_PER_METER);
            const currentMeters = Math.min(GOAL_METERS, rawMeters + this.altitudeLoopBonus);
            const progress = Math.min(1, currentMeters / GOAL_METERS);

            // Компенсируем cam.zoom вокруг центра экрана, чтобы небо всегда закрывало 100% экрана без смещения
            this.skyGfx.setPosition(viewW * 0.5, viewH * 0.5);
            this.skyGfx.setScale(1 / zoom);

            const quantizedProgress = Math.round(progress * 200) / 200;
            if (
                this.lastSkyProgress !== quantizedProgress ||
                Math.abs(this.lastSkyWidth - viewW) > 2 ||
                Math.abs(this.lastSkyHeight - viewH) > 2 ||
                Math.abs(this.lastSkyZoom - zoom) > 0.001
            ) {
                this.lastSkyProgress = quantizedProgress;
                this.lastSkyWidth = viewW;
                this.lastSkyHeight = viewH;
                this.lastSkyZoom = zoom;

                let topColor, bottomColor;
                if (progress < 0.35) {
                    const t = progress / 0.35;
                    topColor = this.lerpHexColor(0x1d4ed8, 0x3b2868, t);
                    bottomColor = this.lerpHexColor(0x7dd3fc, 0xf97316, t);
                } else if (progress < 0.7) {
                    const t = (progress - 0.35) / 0.35;
                    topColor = this.lerpHexColor(0x3b2868, 0x090d16, t);
                    bottomColor = this.lerpHexColor(0xf97316, 0x1e1b4b, t);
                } else {
                    const t = (progress - 0.7) / 0.3;
                    topColor = this.lerpHexColor(0x090d16, 0x02040a, t);
                    bottomColor = this.lerpHexColor(0x1e1b4b, 0x0f172a, t);
                }

                this.skyGfx.clear();
                this.skyGfx.fillGradientStyle(topColor, topColor, bottomColor, bottomColor, 1);
                this.skyGfx.fillRect(-viewW * 0.5 - 20, -viewH * 0.5 - 20, viewW + 40, viewH + 40);
            }

            const starAlphaBase = Math.max(0, (progress - 0.2) / 0.6);
            if (starAlphaBase > 0) {
                this.worldGfx.fillStyle(0xffffff, starAlphaBase * 0.8);
                for (let i = 0; i < this.bgStars.length; i++) {
                    const st = this.bgStars[i];
                    const wy = st.y + worldView.y * 0.35;
                    if (wy < worldView.y - 20 || wy > worldView.bottom + 20) continue;
                    this.worldGfx.fillRect(st.x, wy, st.size, st.size);
                }
            }

            const cloudAlpha = Math.max(0, 0.3 * (1 - progress * 1.15));
            if (cloudAlpha > 0.02) {
                this.worldGfx.fillStyle(0xffffff, cloudAlpha);
                for (let i = 0; i < this.bgClouds.length; i++) {
                    const cl = this.bgClouds[i];
                    cl.x += cl.speed * 0.016;
                    if (cl.x > WORLD_WIDTH + 100) cl.x = -120;
                    const wy = cl.y + worldView.y * 0.2;
                    if (wy < worldView.y - 60 || wy > worldView.bottom + 60) continue;
                    this.worldGfx.fillRoundedRect(cl.x, wy, cl.w, cl.h, 16);
                }
            }
        }

        renderScene() {
            this.resetTextPool();
            const g = this.worldGfx;
            const fg = this.fgGfx;
            g.clear();
            fg.clear();

            this.drawSkyBackground();

            const cam = this.cameras.main;
            const zoom = cam.zoom || 1;
            const viewTop = cam.worldView.y - 80;
            const viewBottom = cam.worldView.bottom + 80;

            g.lineStyle(2, 0xfde047, 0.35);
            for (let lx = 0; lx < WORLD_WIDTH; lx += 16) {
                g.beginPath();
                g.moveTo(lx, GOAL_Y);
                g.lineTo(lx + 8, GOAL_Y);
                g.strokePath();
            }

            if (viewBottom >= GROUND_Y - 10) {
                g.fillStyle(0x15803d, 1);
                g.fillRect(0, GROUND_Y, WORLD_WIDTH, 18);
                g.fillStyle(0x22c55e, 1);
                g.fillRect(0, GROUND_Y, WORLD_WIDTH, 6);
                g.fillStyle(0x3f2e21, 1);
                g.fillRect(0, GROUND_Y + 18, WORLD_WIDTH, 600);
            }

            for (let i = 0; i < this.blocks.length; i++) {
                const b = this.blocks[i];
                if (b.y + b.h < viewTop || b.y > viewBottom) continue;

                const alpha = b.inactive ? 0.45 : 1;
                let shakeOffsetX = 0;
                if (b.type === 'fragile' && b.standTimer > 0) {
                    shakeOffsetX = Math.sin(this.worldTime * 55) * Math.min(3.5, (b.standTimer / 2.0) * 3.5);
                }
                const drawX = b.x + shakeOffsetX;
                const cx = drawX + b.w / 2;
                const cy = b.y + b.h / 2;

                if (b.type === 'goal') {
                    g.fillGradientStyle(0xfef08a, 0xfef08a, 0xf59e0b, 0xf59e0b, 1);
                    g.fillRoundedRect(drawX + 1, b.y + 1, b.w - 2, b.h - 2, 10);
                    g.lineStyle(2, 0xffffff, 1);
                    g.strokeRoundedRect(drawX + 1, b.y + 1, b.w - 2, b.h - 2, 10);
                    this.getWorldText(cx, cy + 1, '★', { fontFamily: 'sans-serif', fontSize: '18px', fontStyle: 'bold', color: '#78350f' });
                } else if (b.type === 'fragile') {
                    const progress = Math.min(1, (b.standTimer || 0) / 2.0);
                    g.fillStyle(progress > 0 ? 0xfed7aa : 0xe2e8f0, progress > 0 ? (0.95 - progress * 0.25) : 0.9);
                    g.fillRoundedRect(drawX + 1, b.y + 1, b.w - 2, b.h - 2, 10);
                    g.fillStyle(progress > 0 ? 0xfdba74 : 0x94a3b8, 1);
                    g.fillRoundedRect(drawX + 2, b.y + b.h - 9, b.w - 4, 8, { tl: 0, tr: 0, bl: 9, br: 9 });
                    g.lineStyle(2, progress > 0 ? 0xf97316 : 0x64748b, 1);
                    g.strokeRoundedRect(drawX + 1, b.y + 1, b.w - 2, b.h - 2, 10);
                } else if (b.type === 'lightning') {
                    g.fillStyle(0x334155, 1);
                    g.fillCircle(drawX + 11, b.y + 21, 9);
                    g.fillCircle(cx, b.y + 22, 10);
                    g.fillCircle(drawX + b.w - 11, b.y + 21, 9);
                    g.fillStyle(0x475569, 1);
                    g.fillCircle(drawX + 13, b.y + 13, 9.5);
                    g.fillCircle(cx, b.y + 11, 11.5);
                    g.fillCircle(drawX + b.w - 13, b.y + 13, 9.5);

                    const boltFlash = Math.sin(this.worldTime * 11 + b.x * 0.7) > 0.2;
                    g.fillStyle(boltFlash ? 0xfef9c3 : 0xfacc15, boltFlash ? 1.0 : 0.45);
                    g.beginPath();
                    g.moveTo(cx + 2, b.y + 23);
                    g.lineTo(cx - 7, b.y + 33);
                    g.lineTo(cx - 1, b.y + 33);
                    g.lineTo(cx - 4, b.y + b.h - 1);
                    g.lineTo(cx + 7, b.y + 30);
                    g.lineTo(cx + 1, b.y + 30);
                    g.closePath();
                    g.fillPath();
                } else {
                    const isNatural = b.type === 'natural';
                    g.fillStyle(b.inactive ? 0xbae6fd : (isNatural ? 0xf1f5f9 : 0xffffff), alpha * (isNatural ? 0.94 : 1));
                    g.fillRoundedRect(drawX + 1, b.y + 1, b.w - 2, b.h - 2, 10);
                    g.fillStyle(b.inactive ? 0x7dd3fc : (isNatural ? 0xcbd5e1 : 0xbae6fd), alpha);
                    g.fillRoundedRect(drawX + 2, b.y + b.h - 9, b.w - 4, 8, { tl: 0, tr: 0, bl: 9, br: 9 });
                    g.lineStyle(b.inactive ? 1.5 : 2, b.inactive ? 0x38bdf8 : (isNatural ? 0x94a3b8 : 0x38bdf8), alpha);
                    g.strokeRoundedRect(drawX + 1, b.y + 1, b.w - 2, b.h - 2, 10);
                }
            }

            if (this.gameState === 'playing') {
                const frontPickup = this.getFrontBodyPickupBlock();
                if (frontPickup) {
                    g.lineStyle(2.5, 0xfbbf24, 0.9);
                    g.strokeRoundedRect(frontPickup.x + 2, frontPickup.y + 2, TILE_SIZE - 4, TILE_SIZE - 4, 9);
                } else if (this.inventory.normal > 0 && this.player.carryingCloud) {
                    const buildCell = this.getBuildTargetCell();
                    const inBounds = buildCell.col >= 0 && buildCell.col < COLS && buildCell.y < GROUND_Y && buildCell.y >= GOAL_Y - TILE_SIZE;
                    if (inBounds) {
                        const bx = buildCell.col * TILE_SIZE;
                        const by = buildCell.y;
                        const occupied = this.blocks.some(b => !b.inactive && Math.abs(b.x - bx) < TILE_SIZE * 0.8 && Math.abs(b.y - by) < TILE_SIZE * 0.8);
                        g.lineStyle(2.5, occupied ? 0xf87171 : 0x38bdf8, occupied ? 0.55 : 0.85);
                        g.strokeRoundedRect(bx + 3, by + 3, TILE_SIZE - 6, TILE_SIZE - 6, 8);
                    }
                } else {
                    const diagPickup = this.getDiagonalPickupBlock();
                    if (diagPickup) {
                        g.lineStyle(2.5, 0xfbbf24, 0.9);
                        g.strokeRoundedRect(diagPickup.x + 2, diagPickup.y + 2, TILE_SIZE - 4, TILE_SIZE - 4, 9);
                    }
                }
            }

            for (let i = 0; i < this.items.length; i++) {
                const it = this.items[i];
                if (it.y < viewTop - 40 || it.y > viewBottom + 40) continue;
                const bobY = it.y + Math.sin(this.worldTime * 3.5 + it.bobOffset) * 4;
                const itemDef = window.ITEM_REGISTRY[it.type];

                if (it.type === 'rocket_part' && it.rocketMeta) {
                    const pulse = 0.7 + 0.3 * Math.sin(this.worldTime * 4.5 + it.bobOffset);
                    g.fillStyle(0xfde047, 0.28 * pulse);
                    g.fillCircle(it.x, bobY, 34);
                    g.fillStyle(0xffffff, 0.85);
                    g.fillCircle(it.x, bobY, 16);
                    g.lineStyle(2.5, 0xfef08a, 0.65 + 0.35 * pulse);
                    g.strokeCircle(it.x, bobY, 21 + Math.sin(this.worldTime * 5) * 2.5);

                    const id = it.rocketMeta.id;
                    if (id === 'body1' || id === 'body2') {
                        g.fillStyle(id === 'body1' ? 0xf8fafc : 0xe2e8f0, 1);
                        g.lineStyle(2, 0x334155, 1);
                        g.fillRoundedRect(it.x - 10, bobY - 14, 20, 28, 4);
                        g.strokeRoundedRect(it.x - 10, bobY - 14, 20, 28, 4);
                        g.fillStyle(id === 'body1' ? 0xef4444 : 0x38bdf8, 1);
                        g.fillCircle(it.x, bobY, 5);
                    } else if (id === 'wingL' || id === 'wingR') {
                        g.fillStyle(0xef4444, 1);
                        g.lineStyle(2, 0x7f1d1d, 1);
                        g.beginPath();
                        if (id === 'wingL') {
                            g.moveTo(it.x + 8, bobY - 12); g.lineTo(it.x - 12, bobY + 12); g.lineTo(it.x + 8, bobY + 12);
                        } else {
                            g.moveTo(it.x - 8, bobY - 12); g.lineTo(it.x + 12, bobY + 12); g.lineTo(it.x - 8, bobY + 12);
                        }
                        g.closePath(); g.fillPath(); g.strokePath();
                    } else if (id === 'engine') {
                        g.fillStyle(0x64748b, 1);
                        g.lineStyle(2, 0x1e293b, 1);
                        g.beginPath();
                        g.moveTo(it.x - 8, bobY - 10); g.lineTo(it.x + 8, bobY - 10);
                        g.lineTo(it.x + 13, bobY + 10); g.lineTo(it.x - 13, bobY + 10);
                        g.closePath(); g.fillPath(); g.strokePath();
                        g.fillStyle(0xf59e0b, 1);
                        g.fillCircle(it.x, bobY + 11, 6);
                    } else if (id === 'nose') {
                        g.fillStyle(0xef4444, 1);
                        g.lineStyle(2, 0xffffff, 1);
                        g.beginPath();
                        g.moveTo(it.x, bobY - 16); g.lineTo(it.x + 12, bobY + 12); g.lineTo(it.x - 12, bobY + 12);
                        g.closePath(); g.fillPath(); g.strokePath();
                    }
                } else {
                    if (it.drifting) {
                        g.fillStyle(0xffffff, 0.22);
                        g.lineStyle(1.5, 0xffffff, 0.65);
                        g.fillCircle(it.x, bobY, 19);
                        g.strokeCircle(it.x, bobY, 19);
                    }
                    const emoji = itemDef ? itemDef.emoji : '✨';
                    this.getWorldText(it.x, bobY + 1, emoji, { fontFamily: 'sans-serif', fontSize: '20px', color: '#ffffff' });

                    if (it.amount && it.amount > 1) {
                        const badgeText = it.type === 'bundle' ? `${it.amount}x2` : `x${it.amount}`;
                        const wBadge = it.type === 'bundle' ? 24 : 18;
                        g.fillStyle(it.type === 'bundle' ? 0xf59e0b : 0x0284c7, 1);
                        g.fillRoundedRect(it.x + 4, bobY + 4, wBadge, 13, 5);
                        this.getWorldText(it.x + (it.type === 'bundle' ? 16 : 13), bobY + 11, badgeText, {
                            fontFamily: 'Rubik, sans-serif', fontSize: '9px', fontStyle: 'bold', color: '#ffffff'
                        });
                    }
                }
            }

            const topSafeOffset = ((cam.width || 600) < 768 ? 112 : 76) / zoom;

            for (let i = 0; i < this.fallingStars.length; i++) {
                const s = this.fallingStars[i];
                if (s.warningTimer > 0) {
                    const warnY = cam.worldView.y + topSafeOffset;
                    fg.fillStyle(0xef4444, 0.9);
                    fg.fillCircle(s.x, warnY, 13);
                    this.getWorldText(s.x, warnY + 1, '!', { fontFamily: 'sans-serif', fontSize: '15px', fontStyle: 'bold', color: '#ffffff' });
                    continue;
                }
                for (let idx = 0; idx < s.trail.length; idx++) {
                    const t = s.trail[idx];
                    const ratio = (idx + 1) / s.trail.length;
                    g.fillStyle(0xfb923c, ratio * 0.5);
                    g.fillCircle(t.x, t.y, s.radius * ratio * 0.85);
                }
                g.fillStyle(0xfef08a, 1);
                g.lineStyle(2.5, 0xf97316, 1);
                g.beginPath();
                const rot = this.worldTime * 8;
                for (let k = 0; k < 10; k++) {
                    const r = k % 2 === 0 ? s.radius : s.radius * 0.48;
                    const ang = rot + (k * Math.PI) / 5;
                    const px = s.x + Math.cos(ang) * r;
                    const py = s.y + Math.sin(ang) * r;
                    if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
                }
                g.closePath(); g.fillPath(); g.strokePath();
            }

            for (let i = 0; i < this.meteors.length; i++) {
                const m = this.meteors[i];
                if (m.warningTimer > 0) {
                    const warnY = cam.worldView.y + topSafeOffset + 4;
                    fg.fillStyle(0xef4444, 0.16);
                    fg.fillRect(m.x, cam.worldView.y, m.w, cam.worldView.height);
                    fg.lineStyle(2, 0xf97316, 0.75);
                    fg.strokeRect(m.x + 2, warnY, m.w - 4, 28);
                    this.getWorldText(m.x + m.w / 2, warnY + 14, '⚠️ МЕТЕОРИТ ⚠️', {
                        fontFamily: 'Rubik, sans-serif', fontSize: '11px', fontStyle: 'bold', color: '#fca5a5'
                    });
                    continue;
                }
                for (let idx = 0; idx < m.trail.length; idx++) {
                    const t = m.trail[idx];
                    const ratio = (idx + 1) / m.trail.length;
                    g.fillStyle(0xef4444, ratio * 0.45);
                    g.fillCircle(t.x, t.y, (m.w * 0.46) * ratio);
                }
                const cx = m.x + m.w / 2;
                const cy = m.y + m.h / 2;
                g.fillStyle(0xf97316, 0.45);
                g.fillCircle(cx, cy, m.w * 0.58);
                g.fillStyle(0x7c2d12, 1);
                g.lineStyle(3, 0xfb923c, 1);
                g.beginPath();
                const rot = this.worldTime * 3;
                for (let k = 0; k < 10; k++) {
                    const ang = rot + (k * 2 * Math.PI) / 10;
                    const rad = (m.w * 0.42) * (k % 2 === 0 ? 1.0 : 0.84);
                    const px = cx + Math.cos(ang) * rad;
                    const py = cy + Math.sin(ang) * rad;
                    if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
                }
                g.closePath(); g.fillPath(); g.strokePath();
            }

            for (let i = 0; i < this.airplanes.length; i++) {
                const p = this.airplanes[i];
                const cx = p.x + p.w / 2;
                const cy = p.y + p.h / 2;
                const d = p.dir;

                g.fillStyle(p.willExplode ? 0xfed7aa : 0xf1f5f9, 1);
                g.lineStyle(2, p.willExplode ? 0xea580c : 0x334155, 1);
                g.fillRoundedRect(cx - 27, cy - 7, 54, 14, 7);
                g.strokeRoundedRect(cx - 27, cy - 7, 54, 14, 7);

                g.fillStyle(p.willExplode ? 0xf97316 : 0xef4444, 1);
                g.beginPath();
                g.moveTo(cx - 26 * d, cy - 7);
                g.lineTo(cx - 32 * d, cy - 18);
                g.lineTo(cx - 18 * d, cy - 7);
                g.closePath(); g.fillPath();

                g.fillStyle(0x38bdf8, 1);
                g.fillRoundedRect(cx + (d === 1 ? 10 : -21), cy - 5, 11, 6, 3);
            }

            for (let i = 0; i < this.bugs.length; i++) {
                const bug = this.bugs[i];
                if (bug.y + bug.h < viewTop || bug.y > viewBottom) continue;
                const cx = bug.x + bug.w / 2;
                const cy = bug.y + bug.h / 2;
                const dir = bug.vx >= 0 ? 1 : -1;
                const legBob = Math.sin(this.worldTime * 22 + i) * 2;

                // Лапки жука
                g.lineStyle(2, 0x1e293b, 1);
                g.beginPath();
                g.moveTo(cx - 8, cy + 4); g.lineTo(cx - 11, bug.y + bug.h + legBob);
                g.moveTo(cx, cy + 4); g.lineTo(cx, bug.y + bug.h - legBob);
                g.moveTo(cx + 8, cy + 4); g.lineTo(cx + 11, bug.y + bug.h + legBob);
                g.strokePath();

                // Панцирь жука
                g.fillStyle(0xdc2626, 1);
                g.lineStyle(2, 0x1e293b, 1);
                g.fillRoundedRect(bug.x + 2, bug.y + 3, bug.w - 4, bug.h - 6, 8);
                g.strokeRoundedRect(bug.x + 2, bug.y + 3, bug.w - 4, bug.h - 6, 8);

                // Пятна и голова
                g.fillStyle(0x1e293b, 1);
                g.fillCircle(cx - 5, cy - 1, 2.3);
                g.fillCircle(cx + 4, cy + 1, 2);
                g.fillCircle(cx + 9 * dir, cy, 4.5);
                g.fillStyle(0xfef08a, 1);
                g.fillCircle(cx + 11 * dir, cy - 1.5, 1.4);
            }

            for (let i = 0; i < this.thrownBlocks.length; i++) {
                const tb = this.thrownBlocks[i];
                const isNatural = tb.type === 'natural';
                g.fillStyle(isNatural ? 0xf1f5f9 : 0xffffff, 0.96);
                g.fillRoundedRect(tb.x, tb.y, tb.w, tb.h, 8);
                g.fillStyle(isNatural ? 0xcbd5e1 : 0xbae6fd, 1);
                g.fillRoundedRect(tb.x + 1, tb.y + tb.h - 7, tb.w - 2, 6, { tl: 0, tr: 0, bl: 7, br: 7 });
                g.lineStyle(2, isNatural ? 0x94a3b8 : 0x38bdf8, 1);
                g.strokeRoundedRect(tb.x, tb.y, tb.w, tb.h, 8);
            }

            this.drawAstronaut(g, fg);

            for (let i = 0; i < this.particles.length; i++) {
                const pt = this.particles[i];
                fg.fillStyle(pt.color, pt.alpha);
                fg.fillCircle(pt.x, pt.y, pt.size);
            }

            for (let i = 0; i < this.floatingTexts.length; i++) {
                const ft = this.floatingTexts[i];
                const txt = this.getWorldText(ft.x, ft.y, ft.text, {
                    fontFamily: 'Rubik, sans-serif', fontSize: '13px', fontStyle: 'bold',
                    color: ft.color, stroke: '#0f172a', strokeThickness: 3
                });
                txt.setAlpha(ft.alpha);
            }

            if (this.wind && this.wind.streaks.length > 0) {
                for (let i = 0; i < this.wind.streaks.length; i++) {
                    const st = this.wind.streaks[i];
                    fg.lineStyle(2, 0xbae6fd, st.alpha);
                    fg.beginPath();
                    fg.moveTo(st.x, st.y);
                    fg.lineTo(st.x + st.len, st.y);
                    fg.strokePath();
                }
            }
        }

        drawAstronaut(g, fg) {
            const p = this.player;
            if (p.invulnTimer > 0 && Math.floor(this.worldTime * 18) % 2 === 0) return;

            const cx = p.x + p.w / 2;
            const cy = p.y + p.h / 2;
            const f = p.facing;

            if (p.parachuteDeployed) {
                g.lineStyle(1.5, 0xcbd5e1, 1);
                g.beginPath();
                g.moveTo(cx - 8, cy - 10); g.lineTo(cx - 24, cy - 46);
                g.moveTo(cx + 8, cy - 10); g.lineTo(cx + 24, cy - 46);
                g.strokePath();

                g.fillStyle(0x10b981, 1);
                g.lineStyle(2, 0xecfdf5, 1);
                g.slice(cx, cy - 46, 26, Math.PI, 0, false);
                g.fillPath(); g.strokePath();
            }

            if (p.hasShield) {
                const blinkLow = p.shieldTimer > 0 && p.shieldTimer < 2.5 && Math.floor(this.worldTime * 10) % 2 === 0;
                if (!blinkLow) {
                    g.lineStyle(2.2, 0x38bdf8, 0.55 + 0.25 * Math.sin(this.worldTime * 6));
                    g.fillStyle(0x38bdf8, 0.12);
                    g.fillCircle(cx, cy, 26);
                    g.strokeCircle(cx, cy, 26);
                }
            }

            g.fillStyle(0xcbd5e1, 1);
            g.lineStyle(1.8, 0x475569, 1);
            const packX = f === 1 ? cx - 14 : cx + 7;
            g.fillRoundedRect(packX, cy - 7, 7, 17, 3);
            g.strokeRoundedRect(packX, cy - 7, 7, 17, 3);

            const legSwing = Math.sin(p.walkFrame) * 4;
            const hasBoots = p.cloudBootsJumps > 0;
            const bootFill = hasBoots ? 0x38bdf8 : 0xf8fafc;
            g.fillStyle(bootFill, 1);
            g.fillRoundedRect(cx - 8, cy + 10 + legSwing * f, 7, 10, 3);
            g.strokeRoundedRect(cx - 8, cy + 10 + legSwing * f, 7, 10, 3);
            g.fillRoundedRect(cx + 1, cy + 10 - legSwing * f, 7, 10, 3);
            g.strokeRoundedRect(cx + 1, cy + 10 - legSwing * f, 7, 10, 3);
            if (hasBoots) {
                g.fillStyle(0xfef08a, 0.9);
                g.fillCircle(cx - 9, cy + 16 + legSwing * f, 2.5);
                g.fillCircle(cx + 9, cy + 16 - legSwing * f, 2.5);
            }

            g.fillStyle(0xffffff, 1);
            g.fillRoundedRect(cx - 10, cy - 6, 20, 18, 6);
            g.strokeRoundedRect(cx - 10, cy - 6, 20, 18, 6);

            g.fillStyle(0x38bdf8, 1);
            g.fillRect(cx - 5, cy - 2, 10, 6);

            g.fillStyle(0xffffff, 1);
            g.fillCircle(cx, cy - 13, 11);
            g.strokeCircle(cx, cy - 13, 11);

            g.fillStyle(0xfbbf24, 1);
            const visorX = f === 1 ? cx - 2 : cx - 10;
            g.fillRoundedRect(visorX, cy - 18, 12, 10, 5);

            // Если в руках облако — держим его над головой (как в Chip & Dale)
            if (p.carryingCloud) {
                const holdBob = p.onGround ? Math.abs(Math.sin(p.walkFrame)) * -2 : 0;
                const cloudSize = 32;
                const cloudX = cx - cloudSize / 2;
                const cloudY = p.y - cloudSize - 5 + holdBob;
                const isNatural = p.carryingCloud.type === 'natural';

                // Поднятые руки скафандра, держащие облако снизу
                g.fillStyle(0xf8fafc, 1);
                g.lineStyle(1.6, 0x475569, 1);
                g.fillRoundedRect(cx - 12, p.y - 9 + holdBob, 5, 11, 2.5);
                g.strokeRoundedRect(cx - 12, p.y - 9 + holdBob, 5, 11, 2.5);
                g.fillRoundedRect(cx + 7, p.y - 9 + holdBob, 5, 11, 2.5);
                g.strokeRoundedRect(cx + 7, p.y - 9 + holdBob, 5, 11, 2.5);

                // Облако над головой
                g.fillStyle(isNatural ? 0xf1f5f9 : 0xffffff, 0.98);
                g.fillRoundedRect(cloudX, cloudY, cloudSize, cloudSize, 8);
                g.fillStyle(isNatural ? 0xcbd5e1 : 0xbae6fd, 1);
                g.fillRoundedRect(cloudX + 1, cloudY + cloudSize - 7, cloudSize - 2, 6, { tl: 0, tr: 0, bl: 7, br: 7 });
                g.lineStyle(2, isNatural ? 0x94a3b8 : 0x38bdf8, 1);
                g.strokeRoundedRect(cloudX, cloudY, cloudSize, cloudSize, 8);
            }

            if (this.wind && (this.wind.warning || this.wind.active)) {
                const bob = Math.sin(this.worldTime * 14) * 2;
                let baseBadgeOffset = -40;
                if (p.parachuteDeployed) baseBadgeOffset = -76;
                else if (p.carryingCloud) baseBadgeOffset = -74;
                const badgeY = baseBadgeOffset + bob;
                const isWarn = this.wind.warning;

                fg.fillStyle(isWarn ? 0x78350f : 0x0f172a, 0.9);
                fg.lineStyle(1.6, isWarn ? 0xfbbf24 : 0x38bdf8, 1);
                fg.fillRoundedRect(cx - 25, cy + badgeY - 10, 50, 19, 9.5);
                fg.strokeRoundedRect(cx - 25, cy + badgeY - 10, 50, 19, 9.5);

                const label = isWarn
                    ? (this.wind.dir === 1 ? '⚠️🌬️➔' : '⬅🌬️⚠️')
                    : (this.wind.dir === 1 ? '🌬️ ➔' : '⬅ 🌬️');
                this.getWorldText(cx, cy + badgeY - 0.5, label, {
                    fontFamily: 'Rubik, sans-serif', fontSize: '11px', fontStyle: 'bold',
                    color: isWarn ? '#fef08a' : '#bae6fd'
                });
            }
        }
    };
})();
