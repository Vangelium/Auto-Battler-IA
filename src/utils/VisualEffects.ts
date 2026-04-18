import { RobotState, Projectile, Particle } from '../types';

export function renderDashTrail(ctx: CanvasRenderingContext2D, robot: RobotState, particles: Particle[]) {
  if (robot.isDashing || (robot.dashTimer && robot.dashTimer > 0)) {
    // Genera partículas de estela de fuego azul
    for(let i=0; i<3; i++) {
      particles.push({
        x: robot.x + (Math.random() - 0.5) * robot.radius,
        y: robot.y + (Math.random() - 0.5) * robot.radius,
        vx: (Math.random() - 0.5) * 2,
        vy: (Math.random() - 0.5) * 2,
        life: 1,
        decay: 0.05,
        color: '#3b82f6', // blue-500
        size: Math.random() * 4 + 2
      });
    }
  }
}

export function renderPlasmaNova(ctx: CanvasRenderingContext2D, p: Projectile) {
  // Dibuja proyectil púrpura y grande si usa "Nova de Plasma"
  ctx.beginPath();
  ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); // Doble tamaño
  ctx.fillStyle = '#a855f7'; // Purple-500
  ctx.shadowBlur = 20;
  ctx.shadowColor = '#d946ef'; // Fuchsia
  ctx.fill();
  ctx.shadowBlur = 0;
}

export function renderOverheat(ctx: CanvasRenderingContext2D, robot: RobotState) {
  if (robot.overheatTimer && robot.overheatTimer > 0) {
    // Hace que el arma brille en rojo/naranja
    // Como el canvas de React dibuja desde el centro (0,0) del robot con el offset aplicado, podemos agregar una capa debajo/encima
    ctx.shadowBlur = 15;
    ctx.shadowColor = '#f97316'; // Orange-500
    
    ctx.beginPath();
    ctx.arc(robot.radius, 0, 6, 0, Math.PI * 2); // Cerca del cañón
    ctx.fillStyle = 'rgba(249, 115, 22, 0.4)';
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

export function renderShieldDome(ctx: CanvasRenderingContext2D, robot: RobotState) {
  if (robot.stasisShieldTimer && robot.stasisShieldTimer > 0) {
    // Dibuja cúpula tipo panal si usa "Escudo Estático"
    ctx.beginPath();
    const rad = robot.radius + 8;
    for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i;
        const px = Math.cos(angle) * rad;
        const py = Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = '#06b6d4'; // Cyan-500
    ctx.lineWidth = 2;
    ctx.fillStyle = 'rgba(6, 182, 212, 0.2)';
    ctx.fill();
    ctx.stroke();
    
    // Líneas internas del panal
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
        const a1 = (Math.PI / 3) * i;
        const a2 = (Math.PI / 3) * (i + 3);
        ctx.moveTo(Math.cos(a1)*rad, Math.sin(a1)*rad);
        ctx.lineTo(Math.cos(a2)*rad, Math.sin(a2)*rad);
    }
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function renderTankRecoil(ctx: CanvasRenderingContext2D, robot: RobotState) {
  // Empuja el robot 2px hacia atrás al disparar si usa "Modo Tanque".
  // Trasladar el ctx basándonos en un pequeño offset almacenado.
  if (robot.tankRecoilOffset) {
    ctx.translate(robot.tankRecoilOffset.x, robot.tankRecoilOffset.y);
  }
}
