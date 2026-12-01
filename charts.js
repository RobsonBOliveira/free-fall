'use strict';

class SimulationCharts {
    constructor(heightCanvasId, velocityCanvasId, accelCanvasId) {
        this.canvases = {
            height: document.getElementById(heightCanvasId),
            velocity: document.getElementById(velocityCanvasId),
            accel: document.getElementById(accelCanvasId)
        };
    }

    /**
     * Desenha os 3 gráficos a partir de uma lista de séries:
     * series = [{ label, color, dashed, history: [{t, y, v, a}] }, ...]
     */
    render(series) {
        this.drawChart(this.canvases.height,   series, 'y', 'Altura (m)',        'Tempo (s)');
        this.drawChart(this.canvases.velocity, series, 'v', 'Velocidade (m/s)',  'Tempo (s)');
        this.drawChart(this.canvases.accel,    series, 'a', 'Aceleração (m/s²)', 'Tempo (s)');
    }

    drawChart(canvas, series, key, yLabel, xLabel) {
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        const pad = { top: 28, right: 16, bottom: 32, left: 48 };

        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);

        // Determina limites dos dados
        let maxT = 1;
        let minVal = 0;
        let maxVal = 1;
        let hasData = false;

        for (const s of series) {
            for (const p of s.history) {
                if (!hasData) {
                    minVal = p[key];
                    maxVal = p[key];
                    hasData = true;
                }
                if (p.t > maxT) maxT = p.t;
                if (p[key] < minVal) minVal = p[key];
                if (p[key] > maxVal) maxVal = p[key];
            }
        }

        // Garante margem vertical confortável
        if (key === 'y') minVal = Math.min(0, minVal);
        if (Math.abs(maxVal - minVal) < 0.5) {
            maxVal += 1;
            minVal -= 1;
        } else {
            const margin = (maxVal - minVal) * 0.12;
            maxVal += margin;
            if (key !== 'y') minVal -= margin;
        }

        const plotW = w - pad.left - pad.right;
        const plotH = h - pad.top - pad.bottom;

        const toX = (t) => pad.left + (t / maxT) * plotW;
        const toY = (val) => pad.top + ((maxVal - val) / (maxVal - minVal)) * plotH;

        // Grade e rótulos do eixo Y
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 1;
        ctx.fillStyle = '#6b7280';
        ctx.font = '10px Arial';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';

        const yTicks = 4;
        for (let i = 0; i <= yTicks; i++) {
            const val = minVal + (i / yTicks) * (maxVal - minVal);
            const y = toY(val);
            ctx.beginPath();
            ctx.moveTo(pad.left, y);
            ctx.lineTo(w - pad.right, y);
            ctx.stroke();
            ctx.fillText(val.toFixed(1), pad.left - 6, y);
        }

        // Linha do zero (se estiver visível)
        if (minVal < 0 && maxVal > 0) {
            const yZero = toY(0);
            ctx.strokeStyle = '#9ca3af';
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(pad.left, yZero);
            ctx.lineTo(w - pad.right, yZero);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // Rótulos do eixo X
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const xTicks = 4;
        for (let i = 0; i <= xTicks; i++) {
            const t = (i / xTicks) * maxT;
            const x = toX(t);
            ctx.fillText(t.toFixed(1) + 's', x, h - pad.bottom + 6);
        }

        // Eixos principais
        ctx.strokeStyle = '#374151';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(pad.left, pad.top);
        ctx.lineTo(pad.left, h - pad.bottom);
        ctx.lineTo(w - pad.right, h - pad.bottom);
        ctx.stroke();

        // Título do eixo Y
        ctx.fillStyle = '#111827';
        ctx.font = 'bold 11px Arial';
        ctx.textAlign = 'left';
        ctx.fillText(yLabel, pad.left, 12);

        // Curvas
        for (const s of series) {
            if (s.history.length < 2) continue;
            ctx.save();
            ctx.strokeStyle = s.color;
            ctx.lineWidth = 2;
            if (s.dashed) ctx.setLineDash([5, 4]);
            ctx.beginPath();
            s.history.forEach((p, idx) => {
                const x = toX(p.t);
                const y = toY(p[key]);
                if (idx === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.stroke();
            ctx.restore();
        }

        // Legenda no canto superior direito
        let legendX = w - pad.right;
        ctx.font = '10px Arial';
        ctx.textAlign = 'right';
        for (let i = series.length - 1; i >= 0; i--) {
            const s = series[i];
            ctx.fillStyle = s.color;
            ctx.fillText('■ ' + s.label, legendX, 12);
            legendX -= ctx.measureText('■ ' + s.label).width + 10;
        }
    }
}