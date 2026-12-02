'use strict';

const canvas = document.getElementById('simulationCanvas');
const ctx = canvas.getContext('2d');

// Controles de modo
const singleModeBtn = document.getElementById('singleModeBtn');
const compareModeBtn = document.getElementById('compareModeBtn');
const singleControls = document.getElementById('singleControls');
const compareControls = document.getElementById('compareControls');
const experimentSelect = document.getElementById('experimentSelect');
const compareNote = document.getElementById('compareNote');

// Controles físicos
const gravityPreset = document.getElementById('gravityPreset');
const customGravityInput = document.getElementById('customGravityInput');
const airResistanceToggle = document.getElementById('airResistanceToggle');
const objectPreset = document.getElementById('objectPreset');
const massInput = document.getElementById('massInput');
const areaInput = document.getElementById('areaInput');
const cdInput = document.getElementById('cdInput');
const rhoInput = document.getElementById('rhoInput');
const heightSlider = document.getElementById('heightSlider');
const v0Slider = document.getElementById('v0Slider');

// Botões
const startButton = document.getElementById('startButton');
const pauseButton = document.getElementById('pauseButton');
const resetButton = document.getElementById('resetButton');
const rulerButton = document.getElementById('rulerButton');
const rulerInstruction = document.getElementById('rulerInstruction');
const helpVectorButton = document.getElementById('helpVectorButton');
const vectorHelpModal = document.getElementById('vectorHelpModal');
const closeModalBtn = document.getElementById('closeModalBtn');

// Displays
const heightValueDisplay = document.getElementById('heightValueDisplay');
const v0ValueDisplay = document.getElementById('v0ValueDisplay');
const timeDisplay = document.getElementById('timeDisplay');
const heightDisplay = document.getElementById('heightDisplay');
const displacementDisplay = document.getElementById('displacementDisplay');
const velocityDisplay = document.getElementById('velocityDisplay');
const accelerationDisplay = document.getElementById('accelerationDisplay');
const gravityForceDisplay = document.getElementById('gravityForceDisplay');
const dragForceDisplay = document.getElementById('dragForceDisplay');
const terminalVelocityRow = document.getElementById('terminalVelocityRow');
const terminalVelocityDisplay = document.getElementById('terminalVelocityDisplay');
const terminalBadge = document.getElementById('terminalBadge');
const summaryPanel = document.getElementById('summary-panel');
const summaryContent = document.getElementById('summaryContent');

// Estado da simulação
const charts = new SimulationCharts('chartHeight', 'chartVelocity', 'chartAccel');
let mode = 'single'; // 'single' | 'compare'
let gameState = 'ready'; // 'ready' | 'running' | 'paused' | 'finished'
let bodies = [];
let idealGhostBody = null; // Referência ideal para gráficos quando ar está ativo no modo único
let animationFrameId = null;
let lastTime = 0;

// Geometria do Canvas
const GROUND_MARGIN = 60;
const TOP_MARGIN = 55;
let PIXELS_PER_METER = 10;
let MAX_WORLD_HEIGHT = 35;

// Régua livre (reaproveitada do projeto original)
let isRulerActive = false;
let isMeasuring = false;
let rulerStart = { x: 0, y: 0 };
let rulerEnd = { x: 0, y: 0 };

function worldYToCanvasY(yMeters) {
    const groundY = canvas.height - GROUND_MARGIN;
    return groundY - yMeters * PIXELS_PER_METER;
}

function getSelectedGravity() {
    if (gravityPreset.value === 'custom') {
        return Math.max(0.1, parseFloat(customGravityInput.value) || 9.81);
    }
    return GRAVITY_PRESETS[gravityPreset.value].g;
}

function applyObjectPreset() {
    const p = OBJECT_PRESETS[objectPreset.value];
    if (!p) return;
    massInput.value = p.mass;
    areaInput.value = p.area;
    cdInput.value = p.cd;
}

function buildBodies() {
    idealGhostBody = null;

    if (mode === 'single') {
        const preset = OBJECT_PRESETS[objectPreset.value] || OBJECT_PRESETS.ball;
        const g = getSelectedGravity();
        const rho = Math.max(0, parseFloat(rhoInput.value) || 0);
        const air = airResistanceToggle.checked;
        const H = parseFloat(heightSlider.value);
        const v0 = -parseFloat(v0Slider.value);

        const mainBody = new FreeFallBody({
            label: air ? 'Com Ar' : 'Ideal',
            mass: Math.max(0.001, parseFloat(massInput.value) || 1),
            area: Math.max(0.001, parseFloat(areaInput.value) || 0.038),
            cd: Math.max(0.01, parseFloat(cdInput.value) || 0.47),
            shape: preset.shape,
            color: preset.color,
            g,
            rho,
            airResistance: air,
            H,
            v0
        });
        bodies = [mainBody];

        // Cria referência ideal para comparação nos gráficos quando o ar está ativo
        if (air) {
            idealGhostBody = new FreeFallBody({
                ...mainBody.config,
                label: 'Ideal (Ref.)',
                color: '#1e88e5',
                airResistance: false
            });
        }
    } else {
        const exp = COMPARISON_EXPERIMENTS[experimentSelect.value];
        bodies = [
            new FreeFallBody(exp.obj1),
            new FreeFallBody(exp.obj2)
        ];
    }

    // Calcula altura máxima (considerando possível lançamento vertical v0 > 0)
    let maxPeak = 10;
    for (const b of bodies) {
        const apex = b.config.v0 > 0
            ? b.config.H + (b.config.v0 * b.config.v0) / (2 * b.config.g)
            : b.config.H;
        if (apex > maxPeak) maxPeak = apex;
    }
    MAX_WORLD_HEIGHT = maxPeak * 1.12;
    const usableHeight = canvas.height - GROUND_MARGIN - TOP_MARGIN;
    PIXELS_PER_METER = usableHeight / MAX_WORLD_HEIGHT;
}

/* ==================== RENDERIZAÇÃO ==================== */

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawEnvironment();
    drawHeightScale();

    const positionsX = bodies.length === 1 ? [canvas.width * 0.48] : [canvas.width * 0.34, canvas.width * 0.62];

    bodies.forEach((body, idx) => {
        const x = positionsX[idx];
        drawDropLine(body, x);
        drawObject(body, x);
        drawPhysicsVectors(body, x);
        if (body.finished) drawImpactMarker(x);
    });

    drawStopwatch();
    drawRuler();
}

function drawEnvironment() {
    const groundY = canvas.height - GROUND_MARGIN;

    // Céu gradiente (identidade visual do projeto original)
    const skyGradient = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGradient.addColorStop(0, '#87CEEB');
    skyGradient.addColorStop(1, '#E0F7FA');
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, canvas.width, groundY);

    // Silhueta suave de prédios ao fundo
    ctx.fillStyle = 'rgba(144, 164, 174, 0.35)';
    for (let x = 20; x < canvas.width; x += 65) {
        const bh = 40 + ((x * 37) % 110);
        ctx.fillRect(x, groundY - bh, 45, bh);
    }

    // Solo
    ctx.fillStyle = '#81C784';
    ctx.fillRect(0, groundY, canvas.width, GROUND_MARGIN);
    ctx.strokeStyle = '#388E3C';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(canvas.width, groundY);
    ctx.stroke();
}

function drawHeightScale() {
    const groundY = canvas.height - GROUND_MARGIN;
    const axisX = 58;

    ctx.save();
    ctx.strokeStyle = '#475569';
    ctx.fillStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.font = '11px Arial';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    ctx.beginPath();
    ctx.moveTo(axisX, TOP_MARGIN - 10);
    ctx.lineTo(axisX, groundY);
    ctx.stroke();

    const step = MAX_WORLD_HEIGHT > 60 ? 20 : MAX_WORLD_HEIGHT > 25 ? 10 : 5;
    for (let h = 0; h <= MAX_WORLD_HEIGHT; h += step) {
        const y = worldYToCanvasY(h);
        if (y < TOP_MARGIN - 10) break;
        ctx.beginPath();
        ctx.moveTo(axisX - 6, y);
        ctx.lineTo(axisX, y);
        ctx.stroke();
        ctx.fillText(`${h} m`, axisX - 10, y);
    }
    ctx.restore();
}

function drawDropLine(body, x) {
    const startY = worldYToCanvasY(body.config.H);
    const groundY = canvas.height - GROUND_MARGIN;

    ctx.save();
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.25)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, startY);
    ctx.lineTo(x, groundY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Marca da altura inicial H
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 12px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(`${body.config.label} (H=${body.config.H}m)`, x, Math.max(20, startY - 22));
    ctx.restore();
}

function drawObject(body, x) {
    const y = worldYToCanvasY(body.y);
    const r = 14;
    ctx.save();
    ctx.translate(x, y);

    switch (body.config.shape) {
        case 'paper':
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 1.5;
            ctx.fillRect(-16, -4, 32, 8);
            ctx.strokeRect(-16, -4, 32, 8);
            break;

        case 'stone':
            ctx.fillStyle = body.config.color;
            ctx.strokeStyle = '#3e2723';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(-13, -4);
            ctx.lineTo(-6, -12);
            ctx.lineTo(9, -10);
            ctx.lineTo(14, 2);
            ctx.lineTo(6, 12);
            ctx.lineTo(-10, 10);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            break;

        case 'parachute':
            // Copa do paraquedas
            ctx.fillStyle = body.config.color;
            ctx.strokeStyle = '#e65100';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, -18, 22, Math.PI, 0, false);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Cordas
            ctx.strokeStyle = '#475569';
            ctx.beginPath();
            ctx.moveTo(-20, -18); ctx.lineTo(0, 4);
            ctx.moveTo(20, -18);  ctx.lineTo(0, 4);
            ctx.stroke();
            // Carga
            ctx.fillStyle = '#334155';
            ctx.fillRect(-6, 4, 12, 10);
            break;

        case 'metal': {
            const grad = ctx.createRadialGradient(-4, -4, 2, 0, 0, r);
            grad.addColorStop(0, '#f8fafc');
            grad.addColorStop(0.5, '#94a3b8');
            grad.addColorStop(1, '#334155');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#1e293b';
            ctx.stroke();
            break;
        }

        default: // ball
            ctx.fillStyle = body.config.color;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#7f1d1d';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            break;
    }

    ctx.restore();
}

function drawArrow(x1, y1, x2, y2, color, label) {
    const dy = y2 - y1;
    if (Math.abs(dy) < 4) return;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const head = 8;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();

    ctx.font = 'bold 12px Arial';
    ctx.fillText(label, x2 + 8, y2 + (dy > 0 ? 4 : -4));
    ctx.restore();
}

function drawPhysicsVectors(body, x) {
    const y = worldYToCanvasY(body.y);
    const showPeso = document.getElementById('chkPeso').checked;
    const showArrasto = document.getElementById('chkArrasto').checked;
    const showVel = document.getElementById('chkVelocidade').checked;
    const showAcc = document.getElementById('chkAceleracao').checked;

    const basePx = 55;
    const fg = body.getGravityForce();
    const fdSigned = body.getDragForceSigned();

    if (showPeso) {
        drawArrow(x, y, x, y + basePx, 'purple', 'P');
    }
    if (showArrasto && body.config.airResistance && Math.abs(fdSigned) > 0.001) {
        const dragPx = Math.min(basePx * 1.4, (Math.abs(fdSigned) / fg) * basePx);
        const dir = fdSigned > 0 ? -1 : 1; // No canvas, Y para cima é negativo
        drawArrow(x, y, x, y + dir * dragPx, '#2196F3', 'Far');
    }
    if (showVel && Math.abs(body.v) > 0.1) {
        const vPx = Math.min(95, Math.abs(body.v) * 2.5);
        const dir = body.v > 0 ? -1 : 1;
        drawArrow(x + 22, y, x + 22, y + dir * vPx, 'red', 'v');
    }
    if (showAcc && Math.abs(body.a) > 0.05) {
        const aPx = Math.min(75, Math.abs(body.a) * 4.5);
        const dir = body.a > 0 ? -1 : 1;
        drawArrow(x - 22, y, x - 22, y + dir * aPx, '#ff9800', 'a');
    }
}

function drawImpactMarker(x) {
    const groundY = canvas.height - GROUND_MARGIN;
    ctx.save();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, groundY, 22, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 11px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('SOLO', x, groundY + 18);
    ctx.restore();
}

function drawStopwatch() {
    const t = bodies.length ? Math.max(...bodies.map(b => b.t)) : 0;
    const cx = canvas.width - 75;
    const cy = 62;
    const radius = 30;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#343a40';
    ctx.stroke();

    const pointerAngle = (t % 1) * 2 * Math.PI - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(pointerAngle) * (radius - 8), cy + Math.sin(pointerAngle) * (radius - 8));
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#dc3545';
    ctx.stroke();

    ctx.fillStyle = '#212529';
    ctx.fillRect(cx - 34, cy + radius + 6, 68, 22);
    ctx.fillStyle = '#00ff00';
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.toFixed(2) + ' s', cx, cy + radius + 17);
    ctx.restore();
}

function drawRuler() {
    if (!isRulerActive) return;
    const dx = rulerEnd.x - rulerStart.x;
    const dy = rulerEnd.y - rulerStart.y;
    const distPx = Math.hypot(dx, dy);
    if (distPx < 3) return;

    ctx.save();
    ctx.strokeStyle = '#e83e8c';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(rulerStart.x, rulerStart.y);
    ctx.lineTo(rulerEnd.x, rulerEnd.y);
    ctx.stroke();

    const distM = distPx / PIXELS_PER_METER;
    const midX = (rulerStart.x + rulerEnd.x) / 2;
    const midY = (rulerStart.y + rulerEnd.y) / 2;
    const txt = distM.toFixed(2) + ' m';

    ctx.font = 'bold 13px Arial';
    const tw = ctx.measureText(txt).width;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillRect(midX - tw / 2 - 5, midY - 11, tw + 10, 22);
    ctx.fillStyle = '#e83e8c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, midX, midY);
    ctx.restore();
}

/* ==================== UI E GRÁFICOS ==================== */

function updateUI() {
    heightValueDisplay.textContent = parseFloat(heightSlider.value).toFixed(1);
    v0ValueDisplay.textContent = parseFloat(v0Slider.value).toFixed(1);

    const b = bodies[0];
    if (!b) return;

    timeDisplay.textContent = b.t.toFixed(2);
    heightDisplay.textContent = b.y.toFixed(2);
    displacementDisplay.textContent = (b.y - b.config.H).toFixed(2);
    velocityDisplay.textContent = ((-b.v) + 0).toFixed(2);
    accelerationDisplay.textContent = ((-b.a) + 0).toFixed(2);
    gravityForceDisplay.textContent = b.getGravityForce().toFixed(2);
    dragForceDisplay.textContent = Math.abs(b.getDragForceSigned()).toFixed(2);

    const vt = b.getTerminalVelocity();
    if (vt !== null) {
        terminalVelocityRow.classList.remove('hidden');
        terminalVelocityDisplay.textContent = vt.toFixed(2);
    } else {
        terminalVelocityRow.classList.add('hidden');
    }

    terminalBadge.classList.toggle('hidden', !b.reachedTerminal);

    // Atualiza gráficos
    const series = bodies.map(obj => ({
        label: obj.config.label,
        color: obj.config.color,
        dashed: false,
        history: obj.history.map(pt => ({ ...pt, v: (-pt.v) + 0, a: (-pt.a) + 0 }))
    }));
    if (idealGhostBody) {
        series.push({
            label: idealGhostBody.config.label,
            color: '#1e88e5',
            dashed: true,
            history: idealGhostBody.history.map(pt => ({ ...pt, v: (-pt.v) + 0, a: (-pt.a) + 0 }))
        });
    }
    charts.render(series);
}

function renderSummary() {
    summaryPanel.classList.remove('hidden');
    summaryContent.innerHTML = bodies.map(b => {
        const s = b.getSummary();
        return `
            <p><strong>${b.config.label}</strong></p>
            <p>• Tempo total: ${s.totalTime.toFixed(2)} s | Vel. final: ${Math.abs(s.finalVelocity).toFixed(2)} m/s</p>
            <p>• Altura inicial: ${s.initialHeight.toFixed(1)} m | Distância: ${s.distanceTraveled.toFixed(2)} m</p>
            <p>• Aceleração média: ${((-s.avgAcceleration) + 0).toFixed(2)} m/s²</p>
        `;
    }).join('<hr style="border:none;border-top:1px solid #a3cfbb;margin:6px 0;">');
}

/* ==================== LOOP DE SIMULAÇÃO ==================== */

function resetSimulation() {
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
    }
    gameState = 'ready';
    lastTime = 0;
    summaryPanel.classList.add('hidden');
    buildBodies();

    startButton.disabled = false;
    pauseButton.disabled = true;
    pauseButton.textContent = 'Pausar';

    updateUI();
    draw();
}

function startSimulation() {
    if (gameState === 'running') return;
    if (gameState === 'finished' || gameState === 'ready') {
        resetSimulation();
    }
    gameState = 'running';
    startButton.disabled = true;
    pauseButton.disabled = false;
    lastTime = performance.now();
    animationFrameId = requestAnimationFrame(animationLoop);
}

function pauseSimulation() {
    if (gameState === 'paused') {
        gameState = 'running';
        pauseButton.textContent = 'Pausar';
        lastTime = performance.now();
        animationFrameId = requestAnimationFrame(animationLoop);
        return;
    }
    if (gameState !== 'running') return;
    gameState = 'paused';
    pauseButton.textContent = 'Continuar';
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
    }
}

function animationLoop(timestamp) {
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    bodies.forEach(b => b.step(dt));
    if (idealGhostBody) idealGhostBody.step(dt);

    updateUI();
    draw();

    const allFinished = bodies.every(b => b.finished);
    if (allFinished) {
        gameState = 'finished';
        startButton.disabled = false;
        pauseButton.disabled = true;
        renderSummary();
    } else if (gameState === 'running') {
        animationFrameId = requestAnimationFrame(animationLoop);
    }
}

/* ==================== EVENTOS ==================== */

singleModeBtn.addEventListener('click', () => {
    mode = 'single';
    singleModeBtn.classList.add('active');
    compareModeBtn.classList.remove('active');
    singleControls.classList.remove('hidden');
    compareControls.classList.add('hidden');
    resetSimulation();
});

compareModeBtn.addEventListener('click', () => {
    mode = 'compare';
    compareModeBtn.classList.add('active');
    singleModeBtn.classList.remove('active');
    compareControls.classList.remove('hidden');
    singleControls.classList.add('hidden');
    resetSimulation();
});

gravityPreset.addEventListener('change', () => {
    const isCustom = gravityPreset.value === 'custom';
    customGravityInput.classList.toggle('hidden', !isCustom);
    if (!isCustom) {
        rhoInput.value = GRAVITY_PRESETS[gravityPreset.value].rho;
    }
    resetSimulation();
});

objectPreset.addEventListener('change', () => {
    applyObjectPreset();
    resetSimulation();
});

[customGravityInput, airResistanceToggle, massInput, areaInput, cdInput, rhoInput, heightSlider, v0Slider, experimentSelect]
    .forEach(el => el.addEventListener('input', resetSimulation));

['chkPeso', 'chkArrasto', 'chkVelocidade', 'chkAceleracao'].forEach(id => {
    document.getElementById(id).addEventListener('change', draw);
});

startButton.addEventListener('click', startSimulation);
pauseButton.addEventListener('click', pauseSimulation);
resetButton.addEventListener('click', resetSimulation);
window.addEventListener('load', () => {
    applyObjectPreset();
    resetSimulation();
});

// Régua livre e Modal (preservados do projeto original)
rulerButton.addEventListener('click', () => {
    isRulerActive = !isRulerActive;
    rulerButton.textContent = isRulerActive ? 'Desativar Régua' : 'Ativar Régua Livre';
    rulerButton.classList.toggle('active', isRulerActive);
    canvas.classList.toggle('measuring', isRulerActive);
    rulerInstruction.classList.toggle('hidden', !isRulerActive);
    if (!isRulerActive) {
        isMeasuring = false;
        draw();
    }
});

function getMousePos(evt) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
        x: (evt.clientX - rect.left) * scaleX,
        y: (evt.clientY - rect.top) * scaleY
    };
}

canvas.addEventListener('mousedown', (evt) => {
    if (!isRulerActive) return;
    isMeasuring = true;
    rulerStart = getMousePos(evt);
    rulerEnd = rulerStart;
    draw();
});
canvas.addEventListener('mousemove', (evt) => {
    if (!isRulerActive || !isMeasuring) return;
    rulerEnd = getMousePos(evt);
    if (gameState !== 'running') draw();
});
canvas.addEventListener('mouseup', () => { isMeasuring = false; });
canvas.addEventListener('mouseleave', () => { isMeasuring = false; });

helpVectorButton.addEventListener('click', () => vectorHelpModal.classList.remove('hidden'));
closeModalBtn.addEventListener('click', () => vectorHelpModal.classList.add('hidden'));
window.addEventListener('click', (e) => {
    if (e.target === vectorHelpModal) vectorHelpModal.classList.add('hidden');
});

// Atalhos de teclado (I, P, R, M)
window.addEventListener('keydown', (event) => {
    if (event.target.tagName === 'INPUT' || event.target.tagName === 'SELECT') return;
    const key = event.key.toLowerCase();
    if (key === 'i' && !startButton.disabled) startButton.click();
    if (key === 'p' && !pauseButton.disabled) pauseButton.click();
    if (key === 'r') resetButton.click();
    if (key === 'm') rulerButton.click();
});