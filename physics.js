'use strict';

/**
 * Presets de aceleração da gravidade (m/s²) e densidade atmosférica padrão (kg/m³)
 */
const GRAVITY_PRESETS = {
    earth: { name: 'Terra', g: 9.81, rho: 1.225 },
    moon:  { name: 'Lua',   g: 1.62, rho: 0.0 },
    mars:  { name: 'Marte', g: 3.71, rho: 0.02 },
    custom:{ name: 'Personalizado', g: 9.81, rho: 1.225 }
};

/**
 * Presets de objetos com parâmetros físicos coerentes no SI
 * mass (kg), area (m²), cd (adimensional), shape (formato visual), color (cor principal)
 */
const OBJECT_PRESETS = {
    ball:      { name: 'Bola de Futebol',  mass: 0.43,  area: 0.038, cd: 0.47, shape: 'ball',      color: '#e53935' },
    stone:     { name: 'Pedra',            mass: 2.50,  area: 0.025, cd: 0.80, shape: 'stone',     color: '#6d4c41' },
    paper:     { name: 'Folha de Papel',   mass: 0.005, area: 0.062, cd: 1.15, shape: 'paper',     color: '#eceff1' },
    metal:     { name: 'Esfera Metálica',  mass: 5.00,  area: 0.015, cd: 0.47, shape: 'metal',     color: '#546e7a' },
    parachute: { name: 'Paraquedas',       mass: 80.0,  area: 28.0,  cd: 1.40, shape: 'parachute', color: '#fb8c00' }
};

/**
 * Experimentos prontos para o Modo Comparação
 */
const COMPARISON_EXPERIMENTS = {
    vacuum_vs_air: {
        label: 'Mesmo objeto: Vácuo × Resistência do ar',
        obj1: { preset: 'ball', mass: 0.43, area: 0.038, cd: 0.47, shape: 'ball', color: '#1e88e5', g: 9.81, rho: 1.225, airResistance: false, H: 50, v0: 0, label: 'Ideal (Vácuo)' },
        obj2: { preset: 'ball', mass: 0.43, area: 0.038, cd: 0.47, shape: 'ball', color: '#e53935', g: 9.81, rho: 1.225, airResistance: true,  H: 50, v0: 0, label: 'Com Ar' }
    },
    diff_mass_vacuum: {
        label: 'Massas diferentes no vácuo (1 kg × 10 kg)',
        obj1: { preset: 'metal', mass: 1.0,  area: 0.02, cd: 0.47, shape: 'metal', color: '#1e88e5', g: 9.81, rho: 1.225, airResistance: false, H: 40, v0: 0, label: '1 kg (Vácuo)' },
        obj2: { preset: 'metal', mass: 10.0, area: 0.02, cd: 0.47, shape: 'metal', color: '#43a047', g: 9.81, rho: 1.225, airResistance: false, H: 40, v0: 0, label: '10 kg (Vácuo)' }
    },
    paper_vs_metal: {
        label: 'Folha de papel × Esfera metálica (com ar)',
        obj1: { preset: 'paper', mass: 0.005, area: 0.062, cd: 1.15, shape: 'paper', color: '#8e24aa', g: 9.81, rho: 1.225, airResistance: true, H: 25, v0: 0, label: 'Folha de Papel' },
        obj2: { preset: 'metal', mass: 5.0,   area: 0.015, cd: 0.47, shape: 'metal', color: '#546e7a', g: 9.81, rho: 1.225, airResistance: true, H: 25, v0: 0, label: 'Esfera Metálica' }
    },
    earth_vs_moon: {
        label: 'Queda na Terra × Queda na Lua',
        obj1: { preset: 'stone', mass: 2.5, area: 0.025, cd: 0.80, shape: 'stone', color: '#1e88e5', g: 9.81, rho: 0, airResistance: false, H: 30, v0: 0, label: 'Terra (9,81 m/s²)' },
        obj2: { preset: 'stone', mass: 2.5, area: 0.025, cd: 0.80, shape: 'stone', color: '#fb8c00', g: 1.62, rho: 0, airResistance: false, H: 30, v0: 0, label: 'Lua (1,62 m/s²)' }
    },
    diff_heights: {
        label: 'Alturas diferentes (20 m × 50 m)',
        obj1: { preset: 'ball', mass: 0.43, area: 0.038, cd: 0.47, shape: 'ball', color: '#1e88e5', g: 9.81, rho: 1.225, airResistance: false, H: 20, v0: 0, label: 'H = 20 m' },
        obj2: { preset: 'ball', mass: 0.43, area: 0.038, cd: 0.47, shape: 'ball', color: '#e53935', g: 9.81, rho: 1.225, airResistance: false, H: 50, v0: 0, label: 'H = 50 m' }
    }
};

class FreeFallBody {
    constructor(config) {
        this.config = Object.assign({
            label: 'Objeto',
            mass: 1.0,
            area: 0.038,
            cd: 0.47,
            shape: 'ball',
            color: '#e53935',
            g: 9.81,
            rho: 1.225,
            airResistance: false,
            H: 30,
            v0: 0
        }, config);

        this.reset();
    }

    reset() {
        this.t = 0;
        this.y = this.config.H;
        this.v = this.config.v0;
        this.a = this.computeAcceleration(this.v);
        this.distanceTraveled = 0;
        this.finished = false;
        this.impactTime = null;
        this.impactVelocity = null;
        this.reachedTerminal = false;
        this.history = [{ t: 0, y: this.y, v: this.v, a: this.a }];
    }

    /**
     * Força gravitacional (módulo em N)
     */
    getGravityForce() {
        return this.config.mass * this.config.g;
    }

    /**
     * Força de arrasto quadrático com sinal (oposta ao movimento)
     * F_arrasto = -sign(v) * 0.5 * rho * Cd * A * v^2
     */
    getDragForceSigned(v = this.v) {
        if (!this.config.airResistance || this.config.rho <= 0) return 0;
        const k = 0.5 * this.config.rho * this.config.cd * this.config.area;
        return -Math.sign(v) * k * v * v;
    }

    /**
     * Aceleração instantânea a(v) no eixo vertical (positivo para cima)
     */
    computeAcceleration(v) {
        const fg = -this.config.mass * this.config.g;
        const fd = this.getDragForceSigned(v);
        return (fg + fd) / this.config.mass;
    }

    /**
     * Velocidade terminal teórica (módulo em m/s)
     */
    getTerminalVelocity() {
        if (!this.config.airResistance || this.config.rho <= 0) return null;
        const denom = this.config.rho * this.config.cd * this.config.area;
        if (denom <= 0) return null;
        return Math.sqrt((2 * this.config.mass * this.config.g) / denom);
    }

    /**
     * Avança a simulação em dt segundos.
     * - Modelo ideal: equações analíticas exatas.
     * - Com resistência do ar: Runge-Kutta de 4ª ordem (RK4).
     */
    step(dt) {
        if (this.finished || dt <= 0) return;

        const prevY = this.y;
        const prevT = this.t;
        const prevV = this.v;

        if (!this.config.airResistance || this.config.rho <= 0) {
            // Modelo Ideal (analítico)
            const nextT = this.t + dt;
            const nextY = this.config.H + this.config.v0 * nextT - 0.5 * this.config.g * nextT * nextT;
            const nextV = this.config.v0 - this.config.g * nextT;
            const nextA = -this.config.g;

            if (nextY <= 0) {
                // Tempo exato de impacto resolvendo H + v0*t - 0.5*g*t² = 0
                const g = this.config.g;
                const v0 = this.config.v0;
                const H = this.config.H;
                const disc = Math.max(0, v0 * v0 + 2 * g * H);
                const tImpact = (v0 + Math.sqrt(disc)) / g;

                this.t = tImpact;
                this.y = 0;
                this.v = v0 - g * tImpact;
                this.a = -g;
                this.distanceTraveled += Math.abs(prevY - 0);
                this.finished = true;
                this.impactTime = tImpact;
                this.impactVelocity = this.v;
            } else {
                this.t = nextT;
                this.y = nextY;
                this.v = nextV;
                this.a = nextA;
                this.distanceTraveled += Math.abs(nextY - prevY);
            }
        } else {
            // Modelo com Resistência do Ar (RK4 com sub-passos para alta estabilidade)
            const subSteps = 4;
            const h = dt / subSteps;

            for (let i = 0; i < subSteps; i++) {
                const y0 = this.y;
                const v0 = this.v;

                const k1_y = v0;
                const k1_v = this.computeAcceleration(v0);

                const k2_y = v0 + 0.5 * h * k1_v;
                const k2_v = this.computeAcceleration(v0 + 0.5 * h * k1_v);

                const k3_y = v0 + 0.5 * h * k2_v;
                const k3_v = this.computeAcceleration(v0 + 0.5 * h * k2_v);

                const k4_y = v0 + h * k3_v;
                const k4_v = this.computeAcceleration(v0 + h * k3_v);

                const nextY = y0 + (h / 6) * (k1_y + 2 * k2_y + 2 * k3_y + k4_y);
                const nextV = v0 + (h / 6) * (k1_v + 2 * k2_v + 2 * k3_v + k4_v);
                const nextT = this.t + h;

                if (nextY <= 0) {
                    // Interpolação linear no sub-passo final para precisão do impacto
                    const frac = y0 / (y0 - nextY);
                    this.t = this.t + frac * h;
                    this.y = 0;
                    this.v = v0 + frac * (nextV - v0);
                    this.a = this.computeAcceleration(this.v);
                    this.distanceTraveled += Math.abs(y0);
                    this.finished = true;
                    this.impactTime = this.t;
                    this.impactVelocity = this.v;
                    break;
                } else {
                    this.distanceTraveled += Math.abs(nextY - y0);
                    this.t = nextT;
                    this.y = nextY;
                    this.v = nextV;
                    this.a = this.computeAcceleration(this.v);
                }
            }

            // Verifica aproximação da velocidade terminal (>= 98% da Vt)
            const vt = this.getTerminalVelocity();
            if (vt && Math.abs(this.v) >= 0.98 * vt) {
                this.reachedTerminal = true;
            }
        }

        // Registra ponto no histórico (evitando excesso de pontos)
        const last = this.history[this.history.length - 1];
        if (this.finished || (this.t - last.t) >= 0.025) {
            this.history.push({ t: this.t, y: this.y, v: this.v, a: this.a });
        }
    }

    getSummary() {
        const totalTime = this.impactTime ?? this.t;
        const avgAccel = totalTime > 0 ? (this.v - this.config.v0) / totalTime : 0;
        return {
            totalTime,
            finalVelocity: this.v,
            initialHeight: this.config.H,
            distanceTraveled: this.distanceTraveled,
            avgAcceleration: avgAccel,
            terminalVelocity: this.getTerminalVelocity()
        };
    }
}