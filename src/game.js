// Black Cat Bomber: Meow Cozy Blast - Core Game Engine

// Grid dimensions
const GRID_COLS = 15;
const GRID_ROWS = 13;
const CELL_SIZE = 40;

// Canvas setup
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

// Game state variables
let currentLevel = 1;
let score = 0;
let lives = 3;
let isProVersion = false;
let currentSkin = 'default'; // 'default', 'calico', 'siamese', 'cyber'
let isGameOver = false;
let isLevelCleared = false;
let isAudioEnabled = true;

// Grid representation: 0=empty, 1=indestructible rock, 2=destructible crate
let grid = [];

// Game entities
let player = {
    x: 0,
    y: 0,
    width: 26,
    height: 26,
    speed: 3,
    baseSpeed: 3,
    bombsPlaced: 0,
    maxBombs: 1,
    blastRange: 2,
    moving: { up: false, down: false, left: false, right: false },
    lastDirection: 'down'
};

let enemies = [];
let bombs = [];
let explosions = []; // Active fire cells
let powerups = [];   // Spawns: { col, row, type } -- 'milk', 'catnip', 'fish'
let exitPortal = null; // { col, row, revealed }

// Keyboard listener
const keys = {};

// Confetti canvas variables
const confettiCanvas = document.getElementById('confetti-canvas');
const cCtx = confettiCanvas.getContext('2d');
let confettiParticles = [];
let confettiAnimationId = null;

// 1. Initializer functions
function initGrid() {
    grid = [];
    for (let r = 0; r < GRID_ROWS; r++) {
        grid[r] = [];
        for (let c = 0; c < GRID_COLS; c++) {
            // Borders and alternating pillars are indestructible
            if (r === 0 || r === GRID_ROWS - 1 || c === 0 || c === GRID_COLS - 1) {
                grid[r][c] = 1;
            } else if (r % 2 === 0 && c % 2 === 0) {
                grid[r][c] = 1;
            } else {
                grid[r][c] = 0; // Empty path
            }
        }
    }
}

// Populate destructible boxes, leaving player corner clear
function populateDestructibleCrates() {
    for (let r = 1; r < GRID_ROWS - 1; r++) {
        for (let c = 1; c < GRID_COLS - 1; c++) {
            // Skip pillars
            if (grid[r][c] === 1) continue;
            
            // Skip player starting corner (1,1), (1,2), (2,1)
            if ((r === 1 && c === 1) || (r === 1 && c === 2) || (r === 2 && c === 1)) {
                continue;
            }
            
            // 45% chance to spawn destructible crates
            if (Math.random() < 0.45) {
                grid[r][c] = 2;
            }
        }
    }
    
    // Choose one crate at random to hide the exit portal
    const crateCells = [];
    for (let r = 1; r < GRID_ROWS - 1; r++) {
        for (let c = 1; c < GRID_COLS - 1; c++) {
            if (grid[r][c] === 2) {
                crateCells.push({ r, c });
            }
        }
    }
    
    if (crateCells.length > 0) {
        const portalCell = crateCells[Math.floor(Math.random() * crateCells.length)];
        exitPortal = { col: portalCell.c, row: portalCell.r, revealed: false };
    } else {
        // Fallback in case no crates spawned
        exitPortal = { col: GRID_COLS - 2, row: GRID_ROWS - 2, revealed: true };
    }
}

// 2. Entity Spawner
function spawnEntities() {
    // Player starts at cell (1,1) centered
    player.x = 1 * CELL_SIZE + (CELL_SIZE - player.width) / 2;
    player.y = 1 * CELL_SIZE + (CELL_SIZE - player.height) / 2;
    player.bombsPlaced = 0;
    
    // Reset inputs
    player.moving = { up: false, down: false, left: false, right: false };
    
    // Reset array variables
    bombs = [];
    explosions = [];
    powerups = [];
    enemies = [];
    
    // Spawn Enemies depending on current level
    const enemyCount = Math.min(3 + currentLevel, 8);
    const validCells = [];
    for (let r = 1; r < GRID_ROWS - 1; r++) {
        for (let c = 1; c < GRID_COLS - 1; c++) {
            if (grid[r][c] === 0 && !(r < 4 && c < 4)) {
                validCells.push({ r, c });
            }
        }
    }
    
    // Shuffle valid cells to distribute enemies
    for (let i = validCells.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [validCells[i], validCells[j]] = [validCells[j], validCells[i]];
    }
    
    const countToSpawn = Math.min(enemyCount, validCells.length);
    for (let i = 0; i < countToSpawn; i++) {
        const cell = validCells[i];
        enemies.push({
            x: cell.c * CELL_SIZE + (CELL_SIZE - 28) / 2,
            y: cell.r * CELL_SIZE + (CELL_SIZE - 28) / 2,
            width: 28,
            height: 28,
            speed: 1.2 + (currentLevel * 0.1),
            dir: Math.random() < 0.5 ? 'horizontal' : 'vertical',
            vx: Math.random() < 0.5 ? 1 : -1,
            vy: Math.random() < 0.5 ? 1 : -1,
            color: Math.random() < 0.35 ? '#dcdde1' : '#f5f6fa' // White mice/cats
        });
    }
}

// 3. Collision Detection Core Mechanics

function isColliding(x, y, width, height, isPlayer = false) {
    // 1. Grid coordinates overlaps
    const leftCol = Math.floor(x / CELL_SIZE);
    const rightCol = Math.floor((x + width - 1) / CELL_SIZE);
    const topRow = Math.floor(y / CELL_SIZE);
    const bottomRow = Math.floor((y + height - 1) / CELL_SIZE);
    
    // Check out of bounds
    if (leftCol < 0 || rightCol >= GRID_COLS || topRow < 0 || bottomRow >= GRID_ROWS) {
        return true;
    }
    
    // Check walls / crates
    for (let r = topRow; r <= bottomRow; r++) {
        for (let c = leftCol; c <= rightCol; c++) {
            if (grid[r][c] === 1 || grid[r][c] === 2) {
                return true;
            }
        }
    }
    
    // 2. Check solid bombs
    for (let b of bombs) {
        // If this is a player collision check, skip if the bomb is still marked as walkable
        if (isPlayer && b.walkable) {
            continue;
        }
        
        // Bomb blocks movement
        const bombLeft = b.col * CELL_SIZE;
        const bombRight = bombLeft + CELL_SIZE;
        const bombTop = b.row * CELL_SIZE;
        const bombBottom = bombTop + CELL_SIZE;
        
        if (x < bombRight && x + width > bombLeft && y < bombBottom && y + height > bombTop) {
            return true;
        }
    }
    
    return false;
}

// Helper to check what cell coordinates a rectangle is occupying
function getCellFromRect(x, y, w, h) {
    return {
        col: Math.floor((x + w/2) / CELL_SIZE),
        row: Math.floor((y + h/2) / CELL_SIZE)
    };
}

// 4. Game Update Loop

function updateGame() {
    if (isGameOver || isLevelCleared) return;
    
    // 1. Update Player Movement
    let dx = 0;
    let dy = 0;
    
    if (keys['ArrowUp'] || keys['w']) {
        dy = -player.speed;
        player.lastDirection = 'up';
    } else if (keys['ArrowDown'] || keys['s']) {
        dy = player.speed;
        player.lastDirection = 'down';
    }
    
    if (keys['ArrowLeft'] || keys['a']) {
        dx = -player.speed;
        player.lastDirection = 'left';
    } else if (keys['ArrowRight'] || keys['d']) {
        dx = player.speed;
        player.lastDirection = 'right';
    }
    
    // Update walkable status of active bombs
    bombs.forEach(b => {
        if (b.walkable) {
            const bombLeft = b.col * CELL_SIZE;
            const bombRight = bombLeft + CELL_SIZE;
            const bombTop = b.row * CELL_SIZE;
            const bombBottom = bombTop + CELL_SIZE;
            
            // Check if player is no longer overlapping the bomb at all
            const overlaps = player.x < bombRight && player.x + player.width > bombLeft &&
                             player.y < bombBottom && player.y + player.height > bombTop;
            if (!overlaps) {
                b.walkable = false;
            }
        }
    });

    // Apply movement with split axes to slide smoothly against walls
    if (dx !== 0) {
        if (!isColliding(player.x + dx, player.y, player.width, player.height, true)) {
            player.x += dx;
        }
    }
    if (dy !== 0) {
        if (!isColliding(player.x, player.y + dy, player.width, player.height, true)) {
            player.y += dy;
        }
    }
    
    // 2. Update Enemies AI
    enemies.forEach(e => {
        let evx = 0;
        let evy = 0;
        
        if (e.dir === 'horizontal') {
            evx = e.vx * e.speed;
        } else {
            evy = e.vy * e.speed;
        }
        
        // Move enemy
        if (!isColliding(e.x + evx, e.y + evy, e.width, e.height)) {
            e.x += evx;
            e.y += evy;
        } else {
            // Turn back or switch directions
            if (e.dir === 'horizontal') {
                e.vx *= -1;
                e.x += e.vx * 3; // step back a bit
            } else {
                e.vy *= -1;
                e.y += e.vy * 3;
            }
            
            // 20% chance to switch axis upon collision
            if (Math.random() < 0.25) {
                e.dir = e.dir === 'horizontal' ? 'vertical' : 'horizontal';
            }
        }
        
        // Check collision with player
        if (rectOverlap(player.x, player.y, player.width, player.height, e.x, e.y, e.width, e.height)) {
            takeDamage();
        }
    });
    
    // 3. Update Bombs countdown timer
    for (let i = bombs.length - 1; i >= 0; i--) {
        const b = bombs[i];
        b.timer -= 16.67; // approx ms per frame
        
        // Play fuse burn sound click
        if (Math.random() < 0.15) {
            playFuseBurn();
        }
        
        if (b.timer <= 0) {
            explodeBomb(b);
            bombs.splice(i, 1);
            player.bombsPlaced = Math.max(0, player.bombsPlaced - 1);
        }
    }
    
    // 4. Update Explosions fire timer
    for (let i = explosions.length - 1; i >= 0; i--) {
        const exp = explosions[i];
        exp.timer -= 16.67;
        
        // Check collision with Player
        const pCell = getCellFromRect(player.x, player.y, player.width, player.height);
        if (pCell.col === exp.col && pCell.row === exp.row) {
            takeDamage();
        }
        
        // Check collision with Enemies
        for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            const eCell = getCellFromRect(e.x, e.y, e.width, e.height);
            if (eCell.col === exp.col && eCell.row === exp.row) {
                enemies.splice(j, 1);
                score += 150; // Points for defeating enemy
            }
        }
        
        // Clear old fire
        if (exp.timer <= 0) {
            explosions.splice(i, 1);
        }
    }
    
    // 5. Check Power-up collection
    for (let i = powerups.length - 1; i >= 0; i--) {
        const pw = powerups[i];
        const pCell = getCellFromRect(player.x, player.y, player.width, player.height);
        
        if (pCell.col === pw.col && pCell.row === pw.row) {
            playItemCollect();
            collectPowerup(pw.type);
            powerups.splice(i, 1);
        }
    }
    
    // 6. Check Portal clearance
    if (exitPortal && exitPortal.revealed && enemies.length === 0) {
        const pCell = getCellFromRect(player.x, player.y, player.width, player.height);
        if (pCell.col === exitPortal.col && pCell.row === exitPortal.row) {
            levelClear();
        }
    }
}

// 5. Bomb Explosion Mechanics (Chain reaction included)

function explodeBomb(bomb) {
    playExplosion();
    
    const centerCol = bomb.col;
    const centerRow = bomb.row;
    const range = bomb.range;
    
    // Centre fire
    addExplosionCell(centerCol, centerRow);
    
    // 4 cardinal directions blast propagation
    const dirs = [
        { dc: 0, dr: -1 }, // Up
        { dc: 0, dr: 1 },  // Down
        { dc: -1, dr: 0 }, // Left
        { dc: 1, dr: 0 }   // Right
    ];
    
    dirs.forEach(d => {
        for (let step = 1; step <= range; step++) {
            const c = centerCol + (d.dc * step);
            const r = centerRow + (d.dr * step);
            
            // Check grid borders
            if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_ROWS) break;
            
            // Hit indestructible pillar
            if (grid[r][c] === 1) break;
            
            // Hit destructible crate
            if (grid[r][c] === 2) {
                grid[r][c] = 0; // Destroy box
                addExplosionCell(c, r);
                score += 50; // Points for destroying crate
                
                // Spawn items chance
                spawnCrateDrops(c, r);
                break; // Stop blast propagation
            }
            
            // Empty corridor path
            addExplosionCell(c, r);
            
            // Chain reaction: check if another bomb is in this cell
            const otherBomb = bombs.find(b => b.col === c && b.row === r);
            if (otherBomb) {
                otherBomb.timer = 0; // Trigger instant explosion on next update
            }
        }
    });
}

function addExplosionCell(col, row) {
    // Avoid duplicates
    if (!explosions.some(e => e.col === col && e.row === row)) {
        explosions.push({ col, row, timer: 400 }); // Fire lasts 400ms
    }
}

// Spawn portal or powerups under boxes
function spawnCrateDrops(col, row) {
    // 1. Is this the exit portal cell?
    if (exitPortal && exitPortal.col === col && exitPortal.row === row) {
        exitPortal.revealed = true;
        return;
    }
    
    // 2. 25% chance to spawn power-up
    if (Math.random() < 0.25) {
        const rand = Math.random();
        let itemType = 'catnip';
        if (rand < 0.33) {
            itemType = 'milk';
        } else if (rand < 0.66) {
            itemType = 'fish';
        }
        powerups.push({ col, row, type: itemType });
    }
}

function collectPowerup(type) {
    score += 100;
    if (type === 'milk') {
        // Speed boost
        player.speed = Math.min(player.speed + 0.5, 5);
        document.getElementById('cat-speed').textContent = `${(player.speed / player.baseSpeed).toFixed(1)}x`;
    } else if (type === 'catnip') {
        // Range boost
        player.blastRange = Math.min(player.blastRange + 1, 6);
        document.getElementById('blast-range').textContent = player.blastRange;
    } else if (type === 'fish') {
        // Extra concurrently active bombs
        player.maxBombs = Math.min(player.maxBombs + 1, 5);
        document.getElementById('bombs-limit').textContent = player.maxBombs;
    }
}

// 6. Character Damage & Lifespans

let isInvulnerable = false;
function takeDamage() {
    if (isInvulnerable || isGameOver || isLevelCleared) return;
    
    playHiss();
    lives--;
    document.getElementById('lives-val').textContent = lives;
    
    if (lives <= 0) {
        triggerGameOver();
    } else {
        // Reset player positions, trigger brief flash invulnerability
        isInvulnerable = true;
        player.x = 1 * CELL_SIZE + (CELL_SIZE - player.width) / 2;
        player.y = 1 * CELL_SIZE + (CELL_SIZE - player.height) / 2;
        
        let flashCount = 0;
        const flashInterval = setInterval(() => {
            flashCount++;
            if (flashCount % 2 === 0) {
                player.width = 26; // Normal drawing helper
            } else {
                player.width = 0;  // Invisible helper
            }
            if (flashCount >= 10) {
                clearInterval(flashInterval);
                player.width = 26;
                isInvulnerable = false;
            }
        }, 150);
    }
}

// Drop bomb request
function dropBomb() {
    if (isGameOver || isLevelCleared) return;
    
    // Check limit
    if (player.bombsPlaced >= player.maxBombs) return;
    
    const pCell = getCellFromRect(player.x, player.y, player.width, player.height);
    
    // Check duplicates
    if (bombs.some(b => b.col === pCell.col && b.row === pCell.row)) return;
    
    bombs.push({
        col: pCell.col,
        row: pCell.row,
        timer: 2300, // 2.3 seconds
        range: player.blastRange,
        walkable: true
    });
    
    player.bombsPlaced++;
    playClick();
}

// Rectangle overlap utility
function rectOverlap(x1, y1, w1, h1, x2, y2, w2, h2) {
    return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2;
}

// 7. Graphic Drawing Canvas Loop

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw cells
    for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
            const val = grid[r][c];
            const x = c * CELL_SIZE;
            const y = r * CELL_SIZE;
            
            if (val === 1) {
                // Indestructible Pillar - Deep Purple block
                ctx.fillStyle = '#1e153a';
                ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
                ctx.strokeStyle = '#9b5de5';
                ctx.lineWidth = 1;
                ctx.strokeRect(x, y, CELL_SIZE, CELL_SIZE);
                
                // Brick lines
                ctx.beginPath();
                ctx.moveTo(x + 5, y + 5);
                ctx.lineTo(x + CELL_SIZE - 5, y + CELL_SIZE - 5);
                ctx.strokeStyle = 'rgba(155, 93, 229, 0.2)';
                ctx.stroke();
            } else if (val === 2) {
                // Destructible Crate - Wooden crate with diagonal cross
                ctx.fillStyle = '#ff7f50';
                ctx.fillRect(x + 2, y + 2, CELL_SIZE - 4, CELL_SIZE - 4);
                
                ctx.strokeStyle = '#ff9f43';
                ctx.lineWidth = 2;
                ctx.strokeRect(x + 4, y + 4, CELL_SIZE - 8, CELL_SIZE - 8);
                
                // Cross planks
                ctx.beginPath();
                ctx.moveTo(x + 6, y + 6);
                ctx.lineTo(x + CELL_SIZE - 6, y + CELL_SIZE - 6);
                ctx.moveTo(x + CELL_SIZE - 6, y + 6);
                ctx.lineTo(x + 6, y + CELL_SIZE - 6);
                ctx.stroke();
            } else {
                // Walkable ground - subtle dark grid
                ctx.fillStyle = '#0c081d';
                ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
                ctx.strokeStyle = 'rgba(155, 93, 229, 0.05)';
                ctx.strokeRect(x, y, CELL_SIZE, CELL_SIZE);
            }
        }
    }
    
    // Draw exit portal
    if (exitPortal && exitPortal.revealed) {
        const px = exitPortal.col * CELL_SIZE + 4;
        const py = exitPortal.row * CELL_SIZE + 4;
        const w = CELL_SIZE - 8;
        const h = CELL_SIZE - 8;
        
        // Draw a cozy cardboard cat box
        ctx.fillStyle = '#d2af76'; // Cardboard brown
        ctx.fillRect(px, py, w, h);
        
        // Open flaps
        ctx.fillStyle = '#a6804a';
        ctx.fillRect(px - 2, py - 4, 8, 4);
        ctx.fillRect(px + w - 6, py - 4, 8, 4);
        
        // Inside shadow
        ctx.fillStyle = '#4c3516';
        ctx.fillRect(px + 4, py + 4, w - 8, h - 8);
    }
    
    // Draw Power-ups
    powerups.forEach(pw => {
        const x = pw.col * CELL_SIZE + CELL_SIZE/2;
        const y = pw.row * CELL_SIZE + CELL_SIZE/2;
        
        ctx.save();
        if (pw.type === 'milk') {
            // Draw milk bottle 🍼
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x - 5, y - 10, 10, 18);
            ctx.fillStyle = '#ff758c';
            ctx.fillRect(x - 4, y - 14, 8, 4);
        } else if (pw.type === 'catnip') {
            // Draw catnip leaf 🌿
            ctx.fillStyle = '#26de81';
            ctx.beginPath();
            ctx.ellipse(x, y, 6, 11, Math.PI / 4, 0, Math.PI * 2);
            ctx.ellipse(x, y, 6, 11, -Math.PI / 4, 0, Math.PI * 2);
            ctx.fill();
        } else if (pw.type === 'fish') {
            // Draw fish skeleton 🐟
            ctx.strokeStyle = '#a4b0be';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(x - 10, y);
            ctx.lineTo(x + 10, y); // backbone
            // Ribs
            ctx.moveTo(x - 4, y - 6); ctx.lineTo(x - 4, y + 6);
            ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6);
            ctx.moveTo(x + 4, y - 6); ctx.lineTo(x + 4, y + 6);
            // Head
            ctx.moveTo(x + 10, y);
            ctx.lineTo(x + 6, y - 4);
            ctx.lineTo(x + 6, y + 4);
            ctx.closePath();
            ctx.stroke();
        }
        ctx.restore();
    });
    
    // Draw active bombs
    bombs.forEach(b => {
        const x = b.col * CELL_SIZE + CELL_SIZE/2;
        const y = b.row * CELL_SIZE + CELL_SIZE/2;
        
        // Bomb body
        ctx.fillStyle = '#2f3542';
        ctx.beginPath();
        ctx.arc(x, y, 15, 0, Math.PI * 2);
        ctx.fill();
        
        // Pulse fuse spark
        const pulse = Math.sin(b.timer / 80) * 4 + 4;
        ctx.fillStyle = '#fee440';
        ctx.beginPath();
        ctx.arc(x + 10, y - 15, pulse + 2, 0, Math.PI * 2);
        ctx.fill();
        
        // Fuse wire
        ctx.strokeStyle = '#ffa502';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x, y - 12);
        ctx.quadraticCurveTo(x + 6, y - 16, x + 10, y - 14);
        ctx.stroke();
    });
    
    // Draw explosion fire cells
    explosions.forEach(exp => {
        const x = exp.col * CELL_SIZE;
        const y = exp.row * CELL_SIZE;
        
        // Fire colors
        ctx.fillStyle = 'rgba(255, 71, 87, 0.65)'; // Outer red
        ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
        
        ctx.fillStyle = 'rgba(255, 165, 2, 0.8)'; // Inner orange
        ctx.fillRect(x + 5, y + 5, CELL_SIZE - 10, CELL_SIZE - 10);
        
        ctx.fillStyle = 'rgba(254, 228, 64, 0.9)'; // Bright yellow center
        ctx.fillRect(x + 12, y + 12, CELL_SIZE - 24, CELL_SIZE - 24);
    });
    
    // Draw Enemies (White Mice / Cats)
    enemies.forEach(e => {
        ctx.save();
        ctx.translate(e.x + e.width/2, e.y + e.height/2);
        
        // Draw round white body
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        
        // Pink ears
        ctx.fillStyle = '#ff758c';
        ctx.beginPath();
        ctx.arc(-8, -9, 4, 0, Math.PI * 2);
        ctx.arc(8, -9, 4, 0, Math.PI * 2);
        ctx.fill();
        
        // Dark eyes
        ctx.fillStyle = '#2f3542';
        ctx.beginPath();
        ctx.arc(-4, -2, 1.5, 0, Math.PI * 2);
        ctx.arc(4, -2, 1.5, 0, Math.PI * 2);
        ctx.fill();
        
        // Pink nose
        ctx.fillStyle = '#ff758c';
        ctx.beginPath();
        ctx.arc(0, 2, 1.5, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.restore();
    });
    
    // Draw Player (Black Cat or Purchased Premium skins)
    if (player.width > 0) { // check if flash invulnerability is hiding drawing
        ctx.save();
        ctx.translate(player.x + player.width/2, player.y + player.height/2);
        
        let bodyColor = '#181522'; // Default black cat
        let eyeColor = '#fee440';  // Default yellow eyes
        let subColor = '#ff758c';  // Cheek blush
        let isCyber = false;
        
        if (currentSkin === 'calico') {
            bodyColor = '#f5f6fa'; // Base white
        } else if (currentSkin === 'siamese') {
            bodyColor = '#f5e6d3'; // Base cream
        } else if (currentSkin === 'cyber') {
            bodyColor = '#0d0a1b';
            eyeColor = '#00f5d4';
            isCyber = true;
        }
        
        // A. Draw Body
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.arc(0, 2, 13, 0, Math.PI * 2);
        ctx.fill();
        
        // If Calico, draw orange and black spot details
        if (currentSkin === 'calico') {
            ctx.fillStyle = '#ffa502'; // Orange spot
            ctx.beginPath();
            ctx.arc(-7, -4, 6, 0, Math.PI*2);
            ctx.fill();
            
            ctx.fillStyle = '#2f3542'; // Black spot
            ctx.beginPath();
            ctx.arc(7, 3, 5, 0, Math.PI*2);
            ctx.fill();
        }
        
        // B. Ears
        ctx.fillStyle = isCyber ? '#f15bb5' : bodyColor;
        if (currentSkin === 'siamese') {
            ctx.fillStyle = '#2f3542'; // Siamese dark ears
        }
        
        // Left Ear
        ctx.beginPath();
        ctx.moveTo(-11, -5);
        ctx.lineTo(-14, -17);
        ctx.lineTo(-4, -11);
        ctx.closePath();
        ctx.fill();
        
        // Right Ear
        ctx.beginPath();
        ctx.moveTo(11, -5);
        ctx.lineTo(14, -17);
        ctx.lineTo(4, -11);
        ctx.closePath();
        ctx.fill();
        
        // C. Siamese face mask details
        if (currentSkin === 'siamese') {
            ctx.fillStyle = '#2f3542'; // Dark mask
            ctx.beginPath();
            ctx.ellipse(0, 2, 9, 7, 0, 0, Math.PI*2);
            ctx.fill();
            
            eyeColor = '#00bbf9'; // Siamese blue eyes
        }
        
        // D. Eyes
        ctx.fillStyle = eyeColor;
        ctx.beginPath();
        ctx.ellipse(-5, -1, 3.5, 4.5, 0, 0, Math.PI * 2);
        ctx.ellipse(5, -1, 3.5, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.ellipse(-5, -1, 1, 3.5, 0, 0, Math.PI * 2);
        ctx.ellipse(5, -1, 1, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
        
        // E. Nose & Mouth
        ctx.fillStyle = '#ff758c';
        ctx.beginPath();
        ctx.moveTo(0, 3);
        ctx.lineTo(-2, 1);
        ctx.lineTo(2, 1);
        ctx.closePath();
        ctx.fill();
        
        // F. Cyber highlight outline
        if (isCyber) {
            ctx.strokeStyle = '#00f5d4';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 2, 14, 0, Math.PI*2);
            ctx.stroke();
        }
        
        ctx.restore();
    }
}

// 8. Main Loops & Frames Controller

function gameLoop() {
    updateGame();
    draw();
    requestAnimationFrame(gameLoop);
}

// 9. Game State Managers

function triggerGameOver() {
    isGameOver = true;
    stopTimer();
    
    document.getElementById('overlay-emoji').textContent = '💀';
    document.getElementById('overlay-title').textContent = 'Game Over';
    document.getElementById('overlay-desc').textContent = `You scored ${score} points at Level ${currentLevel}.`;
    document.getElementById('overlay-action-btn').textContent = 'Try Again 🐾';
    
    document.getElementById('game-overlay').classList.remove('hidden');
}

function levelClear() {
    isLevelCleared = true;
    stopTimer();
    
    // Start particle burst
    for (let i = 0; i < 60; i++) {
        confettiParticles.push(new ConfettiParticle(Math.random() * confettiCanvas.width, Math.random() * confettiCanvas.height - 100));
    }
    startConfetti();
    playMeow();
    
    score += 500; // Level completion bonus!
    
    if (currentLevel === 10 && !isProVersion) {
        document.getElementById('overlay-emoji').textContent = '🔒🐈‍⬛';
        document.getElementById('overlay-title').textContent = 'Free Version Completed!';
        document.getElementById('overlay-desc').textContent = 'You cleared all 10 free levels! Upgrade to the Pro Version to unlock levels 11-40, premium skins, and remove ads.';
        document.getElementById('overlay-action-btn').textContent = 'Upgrade to Pro 💎';
    } else if (currentLevel === 40) {
        document.getElementById('overlay-emoji').textContent = '👑🐈‍⬛';
        document.getElementById('overlay-title').textContent = 'Ultimate Victory!';
        document.getElementById('overlay-desc').textContent = `Congratulations! You cleared all 40 levels of Meow Cozy Blast! Final Score: ${score}.`;
        document.getElementById('overlay-action-btn').textContent = 'Play Again 🔄';
    } else {
        document.getElementById('overlay-emoji').textContent = '🎉🐈‍⬛';
        document.getElementById('overlay-title').textContent = 'Level Cleared!';
        document.getElementById('overlay-desc').textContent = `Cozy exit reached! Level bonus: +500 points.`;
        document.getElementById('overlay-action-btn').textContent = 'Next Level ⏩';
    }
    
    document.getElementById('game-overlay').classList.remove('hidden');
}

function advanceNextLevel() {
    currentLevel++;
    document.getElementById('level-val').textContent = currentLevel;
    document.getElementById('game-overlay').classList.add('hidden');
    
    isLevelCleared = false;
    initLevel();
}

function initLevel() {
    initGrid();
    populateDestructibleCrates();
    spawnEntities();
    startTimer();
}

function startNewGame() {
    currentLevel = 1;
    score = 0;
    lives = 3;
    
    document.getElementById('level-val').textContent = currentLevel;
    document.getElementById('score-val').textContent = score;
    document.getElementById('lives-val').textContent = lives;
    
    // Reset powerups
    player.speed = player.baseSpeed;
    player.maxBombs = 1;
    player.blastRange = 2;
    document.getElementById('cat-speed').textContent = '1.0x';
    document.getElementById('blast-range').textContent = player.blastRange;
    document.getElementById('bombs-limit').textContent = player.maxBombs;
    
    document.getElementById('game-overlay').classList.add('hidden');
    isGameOver = false;
    isLevelCleared = false;
    
    initLevel();
}

// Game Timer
let timerSeconds = 0;
let timerInterval = null;
function startTimer() {
    stopTimer();
    timerSeconds = 0;
    document.getElementById('timer-val').textContent = '00:00';
    timerInterval = setInterval(() => {
        timerSeconds++;
        const m = Math.floor(timerSeconds / 60).toString().padStart(2, '0');
        const s = (timerSeconds % 60).toString().padStart(2, '0');
        document.getElementById('timer-val').textContent = `${m}:${s}`;
    }, 1000);
}
function stopTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

// 10. Monetization simulated purchase flow

// Load Pro version status from LocalStorage
function loadPurchaseState() {
    // 1. Check local storage first for fast load
    const saved = localStorage.getItem('black_cat_bomber_pro');
    if (saved === 'true') {
        isProVersion = true;
        applyProUpgradeUI();
        return;
    }

    // 2. If running inside a Windows AppX container, query active license from MS Store API
    if (typeof Windows !== 'undefined' && Windows.Services && Windows.Services.Store) {
        try {
            const storeContext = Windows.Services.Store.StoreContext.getDefault();
            storeContext.getCustomerPurchaseResultsAsync().then(function (result) {
                // "pro_upgrade" must match the Add-on Store ID registered in Microsoft Partner Center
                const hasLicense = result.licenses.has("pro_upgrade");
                if (hasLicense) {
                    localStorage.setItem('black_cat_bomber_pro', 'true');
                    isProVersion = true;
                    applyProUpgradeUI();
                    draw();
                }
            });
        } catch (e) {
            console.error("Failed to fetch licenses from Microsoft Store: ", e);
        }
    }
}

function applyProUpgradeUI() {
    // 1. Hide Ad slots
    const adBanner = document.getElementById('ad-banner');
    if (adBanner) adBanner.classList.add('hidden');
    
    // 2. Show pro badge
    document.getElementById('pro-badge').classList.remove('hidden');
    
    // 3. Hide / disable Go Pro buttons
    document.getElementById('open-shop-btn').classList.add('hidden');
    const hint = document.querySelector('.shop-hint');
    if (hint) hint.textContent = 'Pro Version active! Thank you for your support! 💎';
    
    // 4. Unlock all premium skin buttons
    const skinButtons = document.querySelectorAll('.skin-btn');
    skinButtons.forEach(btn => {
        const skin = btn.getAttribute('data-skin');
        if (skin !== 'default') {
            btn.classList.remove('locked');
            // Remove the lock emoji from button text
            if (skin === 'calico') btn.textContent = '🎨 Calico';
            if (skin === 'siamese') btn.textContent = '🎨 Siamese';
            if (skin === 'cyber') btn.textContent = '🎨 Cyber';
        }
    });
}

function simulatePurchase() {
    // 1. If running in production Windows AppX package, trigger native Store flow
    if (typeof Windows !== 'undefined' && Windows.Services && Windows.Services.Store) {
        try {
            const storeContext = Windows.Services.Store.StoreContext.getDefault();
            const storeId = "pro_upgrade"; // Must match Add-on ID in Partner Center
            
            // Displays secure native Windows overlay payment dialog
            storeContext.requestPurchaseAsync(storeId).then(function (result) {
                if (result.status === Windows.Services.Store.StorePurchaseStatus.succeeded) {
                    playMeow();
                    localStorage.setItem('black_cat_bomber_pro', 'true');
                    isProVersion = true;
                    applyProUpgradeUI();
                    
                    // Close shop modal
                    document.getElementById('shop-modal').classList.add('hidden');
                    
                    // Unlock skin Calico
                    currentSkin = 'calico';
                    const skinButtons = document.querySelectorAll('.skin-btn');
                    skinButtons.forEach(btn => {
                        btn.classList.remove('active');
                        if (btn.getAttribute('data-skin') === 'calico') {
                            btn.classList.add('active');
                        }
                    });
                    
                    // Check if stuck at Level 10 free clearance screen
                    if (isLevelCleared && currentLevel === 10) {
                        document.getElementById('overlay-emoji').textContent = '🎉🐈‍⬛';
                        document.getElementById('overlay-title').textContent = 'Pro Unlocked!';
                        document.getElementById('overlay-desc').textContent = 'Pro version active! Level 11 is now unlocked. Press Next Level to continue!';
                        document.getElementById('overlay-action-btn').textContent = 'Next Level ⏩';
                    }
                    
                    draw();
                    alert("Thank you! Pro Version successfully activated. Custom Calico Cat skin applied! 🐾");
                } else {
                    alert("Purchase was not completed or failed. (Status: " + result.status + ")");
                }
            });
        } catch (e) {
            alert("Error triggering Store payment: " + e.message);
        }
    } else {
        // 2. Fallback Mockup for Mac local browser testing
        playMeow();
        localStorage.setItem('black_cat_bomber_pro', 'true');
        isProVersion = true;
        applyProUpgradeUI();
        
        document.getElementById('shop-modal').classList.add('hidden');
        
        currentSkin = 'calico';
        const skinButtons = document.querySelectorAll('.skin-btn');
        skinButtons.forEach(btn => {
            btn.classList.remove('active');
            if (btn.getAttribute('data-skin') === 'calico') {
                btn.classList.add('active');
            }
        });
        
        if (isLevelCleared && currentLevel === 10) {
            document.getElementById('overlay-emoji').textContent = '🎉🐈‍⬛';
            document.getElementById('overlay-title').textContent = 'Pro Unlocked!';
            document.getElementById('overlay-desc').textContent = 'Pro version active! Level 11 is now unlocked. Press Next Level to continue!';
            document.getElementById('overlay-action-btn').textContent = 'Next Level ⏩';
        }
        
        draw();
        alert("Thank you! Pro Version successfully activated. Custom Calico Cat skin applied! (Local Mockup Mode on Mac) 🐾");
    }
}

// 11. Confetti Animation Loops (victory particle generator)

class ConfettiParticle {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.size = Math.random() * 8 + 5;
        const colors = ['#9b5de5', '#f15bb5', '#fee440', '#00f5d4', '#00bbf9', '#ff9f43'];
        this.color = colors[Math.floor(Math.random() * colors.length)];
        this.vx = Math.random() * 4 - 2;
        this.vy = Math.random() * 5 + 3;
        this.gravity = 0.12;
        this.rotation = Math.random() * Math.PI * 2;
        this.rotationSpeed = Math.random() * 0.2 - 0.1;
        this.opacity = 1;
        this.decay = Math.random() * 0.015 + 0.01;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += this.gravity;
        this.rotation += this.rotationSpeed;
        this.opacity -= this.decay;
    }
    draw() {
        cCtx.save();
        cCtx.translate(this.x, this.y);
        cCtx.rotate(this.rotation);
        cCtx.fillStyle = this.color;
        cCtx.globalAlpha = this.opacity;
        cCtx.fillRect(-this.size/2, -this.size/2, this.size, this.size);
        cCtx.restore();
    }
}

function startConfetti() {
    if (confettiAnimationId) cancelAnimationFrame(confettiAnimationId);
    
    function loop() {
        cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
        
        // Spawn particles
        if (!document.getElementById('game-overlay').classList.contains('hidden') && confettiParticles.length < 100) {
            confettiParticles.push(new ConfettiParticle(Math.random() * confettiCanvas.width, -10));
        }
        
        for (let i = confettiParticles.length - 1; i >= 0; i--) {
            const p = confettiParticles[i];
            p.update();
            p.draw();
            if (p.opacity <= 0 || p.y > confettiCanvas.height) {
                confettiParticles.splice(i, 1);
            }
        }
        
        if (confettiParticles.length > 0) {
            confettiAnimationId = requestAnimationFrame(loop);
        } else {
            cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
            confettiAnimationId = null;
        }
    }
    loop();
}

function resizeConfetti() {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeConfetti);
resizeConfetti();

// 12. DOM Event Listeners Setup

document.addEventListener('DOMContentLoaded', () => {
    // Listen for controls
    window.addEventListener('keydown', e => {
        keys[e.key] = true;
        if (e.key === ' ') {
            dropBomb();
        }
    });
    
    window.addEventListener('keyup', e => {
        keys[e.key] = false;
    });
    
    // Mute sound toggle
    const soundBtn = document.getElementById('sound-btn');
    soundBtn.addEventListener('click', () => {
        isSoundEnabled = !isSoundEnabled;
        if (isSoundEnabled) {
            soundBtn.textContent = '🔊 Sound';
            playClick();
        } else {
            soundBtn.textContent = '🔇 Mute';
        }
    });
    
    // Restart actions
    document.getElementById('restart-btn').addEventListener('click', () => {
        playClick();
        startNewGame();
    });
    
    document.getElementById('overlay-action-btn').addEventListener('click', () => {
        playClick();
        if (isLevelCleared) {
            if (currentLevel === 10 && !isProVersion) {
                // Open shop modal for upgrade
                document.getElementById('shop-modal').classList.remove('hidden');
            } else if (currentLevel === 40) {
                // Ultimate victory, restart game
                startNewGame();
            } else {
                advanceNextLevel();
            }
        } else {
            startNewGame();
        }
    });
    
    // Shop modals
    document.getElementById('open-shop-btn').addEventListener('click', () => {
        playClick();
        document.getElementById('shop-modal').classList.remove('hidden');
    });
    
    document.getElementById('close-shop-btn').addEventListener('click', () => {
        playClick();
        document.getElementById('shop-modal').classList.add('hidden');
    });
    
    document.getElementById('purchase-btn').addEventListener('click', () => {
        simulatePurchase();
    });
    
    // Close ad banner trigger (simulates ad close)
    document.getElementById('close-ad-btn').addEventListener('click', () => {
        playClick();
        alert("Ads can be disabled permanently by upgrading to the Pro Version in our Shop! 💎");
    });
    
    // Interactive event to unlock AudioContext
    document.body.addEventListener('mousedown', () => {
        initAudio();
    }, { once: true });
    
    // Skins selection click listeners
    const skinButtons = document.querySelectorAll('.skin-btn');
    skinButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            playClick();
            const skin = btn.getAttribute('data-skin');
            
            if (btn.classList.contains('locked')) {
                // If skin is locked, open the shop upgrade popup
                document.getElementById('shop-modal').classList.remove('hidden');
            } else {
                // Apply skin
                currentSkin = skin;
                skinButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                draw(); // Redraw immediately to reflect new skin
            }
        });
    });

    // Start game engine!
    loadPurchaseState();
    startNewGame();
    gameLoop();
});
