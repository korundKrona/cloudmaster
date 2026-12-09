(function () {
    const { SCOREBOARD_KEY } = window.GameConfig;

    window.getScoreboard = function () {
        try {
            const raw = localStorage.getItem(SCOREBOARD_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch (e) {}
        return [
            { id: 'def1', name: 'Юрий Г.', height: 700, parts: 6, win: true, date: 'Рекорд' },
            { id: 'def2', name: 'Нил А.', height: 530, parts: 4, win: false, date: 'Рекорд' },
            { id: 'def3', name: 'Валентина Т.', height: 360, parts: 3, win: false, date: 'Рекорд' },
            { id: 'def4', name: 'Алексей Л.', height: 220, parts: 2, win: false, date: 'Рекорд' }
        ];
    };

    window.recordScore = function (heightMeters, partsCount, isWin) {
        const list = window.getScoreboard();
        const entryId = 'run_' + Date.now();
        const nowStr = new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
        list.push({
            id: entryId,
            name: window.tgPlayerName,
            height: Math.max(0, Math.round(heightMeters)),
            parts: partsCount,
            win: isWin,
            date: nowStr
        });
        list.sort((a, b) => b.height - a.height || b.parts - a.parts);
        const trimmed = list.slice(0, 8);
        try {
            localStorage.setItem(SCOREBOARD_KEY, JSON.stringify(trimmed));
        } catch (e) {}
        return { list: trimmed, currentId: entryId };
    };

    window.renderScoreboard = function (list, highlightId = null, currentHeight = null) {
        const scoreboardSection = document.getElementById('scoreboardSection');
        const scoreboardList = document.getElementById('scoreboardList');
        const currentRunBadge = document.getElementById('currentRunBadge');

        scoreboardSection.classList.remove('hidden');
        if (currentHeight !== null) {
            currentRunBadge.textContent = `Ваш результат: ${Math.round(currentHeight)} м`;
            currentRunBadge.classList.remove('hidden');
        } else {
            currentRunBadge.classList.add('hidden');
        }

        scoreboardList.innerHTML = '';
        list.slice(0, 6).forEach((entry, idx) => {
            const isCurrent = entry.id === highlightId;
            const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
            const row = document.createElement('div');
            row.className = `flex items-center justify-between px-2.5 py-1.5 rounded-xl border ${
                isCurrent
                    ? 'bg-amber-500/20 border-amber-400 text-white font-bold'
                    : 'bg-slate-900/70 border-slate-700/60 text-slate-300'
            }`;
            row.innerHTML = `
                <div class="flex items-center gap-2 truncate">
                    <span class="w-5 text-center font-extrabold">${medal}</span>
                    <span class="truncate">${entry.name} ${isCurrent ? '(Вы)' : ''}</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <span class="text-[11px] text-amber-300 font-semibold">🚀 ${entry.parts}/6</span>
                    <span class="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-300 font-extrabold">${entry.height} м</span>
                </div>
            `;
            scoreboardList.appendChild(row);
        });
    };
})();
