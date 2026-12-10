window.GameConfig = {
    TILE_SIZE: 44,
    COLS: 20,
    WORLD_WIDTH: 880,
    GROUND_Y: 0,
    GOAL_METERS: 700,
    PIXELS_PER_METER: 12,
    GOAL_Y: -8400,
    GRAVITY: 1320,
    JUMP_VELOCITY: -595,
    MOVE_SPEED: 285,
    SAFE_FALL_VELOCITY: 760,
    COYOTE_TIME: 0.12,
    JUMP_BUFFER_TIME: 0.15,
    SHIELD_DURATION: 10,
    CLOUD_BOOTS_JUMPS: 5,
    THROW_SPEED: 520,
    MAX_SHIELDS_PER_50M: 2,
    MAX_BOOTS_PER_50M: 2,
    SCOREBOARD_KEY: 'sky_climb_astronaut_scoreboard_phaser_v1',
    ROCKET_PART_DEFS: [
        { id: 'body1', name: 'Корпус ракеты (Нижний)', icon: '🚀', color: '#f8fafc', accent: '#ef4444', targetMeters: 90 },
        { id: 'wingL', name: 'Левое крыло ракеты', icon: '🪽', color: '#ef4444', accent: '#fca5a5', targetMeters: 200 },
        { id: 'body2', name: 'Корпус ракеты (Верхний)', icon: '🛰️', color: '#e2e8f0', accent: '#38bdf8', targetMeters: 320 },
        { id: 'wingR', name: 'Правое крыло ракеты', icon: '🪽', color: '#ef4444', accent: '#fca5a5', targetMeters: 440 },
        { id: 'engine', name: 'Двигатель сопла', icon: '🔥', color: '#94a3b8', accent: '#f59e0b', targetMeters: 550 },
        { id: 'nose', name: 'Макушка (Носовой обтекатель)', icon: '🔺', color: '#ef4444', accent: '#fde047', targetMeters: 660 }
    ]
};
