window.ITEM_REGISTRY = {
    fluff: {
        id: 'fluff',
        emoji: '☁️',
        isResource: true,
        magnetizable: true,
        onCollect(scene, item) {
            const qty = item.amount || 1;
            scene.resources.fluff += qty;
            scene.events.emit('sfx:play', 'collect');
            scene.events.emit('haptic:trigger', 'light');
            scene.events.emit('fx:particles', { x: item.x, y: item.y, color: 0xffffff, count: 10 });
            scene.events.emit('fx:text', { x: item.x, y: item.y - 10, text: `+${qty} Пух ☁️`, color: '#f8fafc' });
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
            scene.events.emit('sfx:play', 'collect');
            scene.events.emit('haptic:trigger', 'light');
            scene.events.emit('fx:particles', { x: item.x, y: item.y, color: 0xd97706, count: 10 });
            scene.events.emit('fx:text', { x: item.x, y: item.y - 10, text: `+${qty} Каркас 🪵`, color: '#fcd34d' });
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
            scene.events.emit('sfx:play', 'craft');
            scene.events.emit('haptic:trigger', 'medium');
            scene.events.emit('fx:particles', { x: item.x, y: item.y, color: 0xfde047, count: 16 });
            scene.events.emit('fx:particles', { x: item.x, y: item.y, color: 0x38bdf8, count: 12 });
            scene.events.emit('fx:text', { x: item.x, y: item.y - 12, text: `📦 Набор: +${qty}☁️ и +${qty}🪵!`, color: '#fde047' });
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
            scene.events.emit('sfx:play', 'collect');
            scene.events.emit('haptic:trigger', 'medium');
            scene.events.emit('fx:particles', { x: item.x, y: item.y, color: 0x34d399, count: 14 });
            scene.events.emit('fx:text', { x: item.x, y: item.y - 10, text: '+Парашют 🪂', color: '#34d399' });
        }
    },
    shield: {
        id: 'shield',
        emoji: '🛡️',
        isGear: true,
        spawnWeight: 45,
        magnetizable: false,
        onCollect(scene, item) {
            scene.player.hasShield = true;
            scene.events.emit('sfx:play', 'collect');
            scene.events.emit('haptic:trigger', 'medium');
            scene.events.emit('fx:particles', { x: item.x, y: item.y, color: 0x38bdf8, count: 14 });
            scene.events.emit('fx:text', { x: item.x, y: item.y - 10, text: '+Энергощит 🛡️', color: '#38bdf8' });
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
                scene.events.emit('sfx:play', 'rocket_part');
                scene.events.emit('haptic:trigger', 'success');
                scene.events.emit('fx:particles', { x: item.x, y: item.y, color: 0xfacc15, count: 22 });
                scene.events.emit('fx:text', {
                    x: item.x,
                    y: item.y - 16,
                    text: `🚀 ${item.rocketMeta.name} (${scene.collectedRocketParts.length}/6)!`,
                    color: '#fde047'
                });
            }
        }
    }
};
