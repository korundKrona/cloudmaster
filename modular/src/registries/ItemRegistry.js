window.ITEM_REGISTRY = {
    fluff: {
        id: 'fluff',
        emoji: '☁️',
        isResource: true,
        magnetizable: true,
        onCollect(scene, item) {
            const qty = item.amount || 1;
            scene.resources.fluff += qty;
            scene.playSfx('collect');
            scene.triggerHaptic('light');
            scene.createParticles(item.x, item.y, 0xffffff, 10);
            scene.addFloatingText(item.x, item.y - 10, `+${qty} Пух ☁️`, '#f8fafc');
            scene.checkAutoCraft();
        }
    },
    wood: {
        id: 'wood',
        emoji: '🪵',
        isResource: true,
        magnetizable: true,
        onCollect(scene, item) {
            const qty = item.amount || 1;
            scene.resources.wood += qty;
            scene.playSfx('collect');
            scene.triggerHaptic('light');
            scene.createParticles(item.x, item.y, 0xd97706, 10);
            scene.addFloatingText(item.x, item.y - 10, `+${qty} Каркас 🪵`, '#fcd34d');
            scene.checkAutoCraft();
        }
    },
    bundle: {
        id: 'bundle',
        emoji: '📦',
        isResource: true,
        magnetizable: true,
        onCollect(scene, item) {
            const qty = item.amount || 3;
            scene.resources.fluff += qty;
            scene.resources.wood += qty;
            scene.playSfx('craft');
            scene.triggerHaptic('medium');
            scene.createParticles(item.x, item.y, 0xfde047, 16);
            scene.createParticles(item.x, item.y, 0x38bdf8, 12);
            scene.addFloatingText(item.x, item.y - 12, `📦 Набор: +${qty}☁️ и +${qty}🪵!`, '#fde047');
            scene.checkAutoCraft();
        }
    },
    parachute: {
        id: 'parachute',
        emoji: '🪂',
        isGear: true,
        spawnWeight: 55,
        magnetizable: false,
        onCollect(scene, item) {
            scene.player.hasParachute = true;
            scene.playSfx('collect');
            scene.triggerHaptic('medium');
            scene.createParticles(item.x, item.y, 0x34d399, 14);
            scene.addFloatingText(item.x, item.y - 10, '+Парашют 🪂', '#34d399');
        }
    },
    shield: {
        id: 'shield',
        emoji: '🛡️',
        isGear: true,
        spawnWeight: 20,
        magnetizable: false,
        onCollect(scene, item) {
            const dur = window.GameConfig.SHIELD_DURATION || 10;
            scene.player.hasShield = true;
            scene.player.shieldTimer = dur;
            scene.playSfx('collect');
            scene.triggerHaptic('medium');
            scene.createParticles(item.x, item.y, 0x38bdf8, 14);
            scene.addFloatingText(item.x, item.y - 10, `+Энергощит 🛡️ (${dur}с)`, '#38bdf8');
        }
    },
    cloud_boots: {
        id: 'cloud_boots',
        emoji: '🥾',
        isGear: true,
        spawnWeight: 20,
        magnetizable: false,
        onCollect(scene, item) {
            const jumps = window.GameConfig.CLOUD_BOOTS_JUMPS || 5;
            const burned = scene.inventory.normal;
            scene.inventory.normal = 0;
            scene.syncCarriedCloud();

            scene.player.cloudBootsJumps = jumps;
            scene.player.bootsCloudSpawnedThisFall = false;

            scene.playSfx(burned > 0 ? 'burn' : 'collect');
            scene.triggerHaptic('medium');
            scene.createParticles(item.x, item.y, 0x38bdf8, 14);
            if (burned > 0) {
                scene.createParticles(scene.player.x + scene.player.w / 2, scene.player.y, 0xf97316, 14);
                scene.addFloatingText(item.x, item.y - 14, `+🥾 Ботинки (${jumps} пр.)! 🔥 -${burned} бл.`, '#fbbf24');
            } else {
                scene.addFloatingText(item.x, item.y - 12, `+🥾 Облачные ботинки (${jumps} пр.)!`, '#38bdf8');
            }
        }
    },
    rocket_part: {
        id: 'rocket_part',
        emoji: '🚀',
        magnetizable: false,
        onCollect(scene, item) {
            if (!item.rocketMeta) return;
            if (!scene.collectedRocketParts.includes(item.rocketMeta.id)) {
                scene.collectedRocketParts.push(item.rocketMeta.id);
                scene.playSfx('rocket_part');
                scene.triggerHaptic('success');
                scene.createParticles(item.x, item.y, 0xfacc15, 22);
                scene.addFloatingText(
                    item.x,
                    item.y - 16,
                    `🚀 ${item.rocketMeta.name} (${scene.collectedRocketParts.length}/6)!`,
                    '#fde047'
                );
            }
        }
    }
};
