// Game constants
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const webcam = document.getElementById('webcam');
const handCanvas = document.getElementById('handCanvas');
const handCtx = handCanvas.getContext('2d');

// Set canvas dimensions
canvas.width = 800;
canvas.height = 600;
handCanvas.width = 160;
handCanvas.height = 120;

// Game variables
let gameStarted = false;
let gameOver = false;
let score = 0;
let highScore = localStorage.getItem('highScore') || 0;
document.getElementById('highScore').textContent = highScore;

// Bird properties
const bird = {
    x: 100,
    y: 300,
    width: 40,
    height: 30,
    velocity: 0,
    gravity: 0.25,
    jumpStrength: -8,
    rotation: 0
};

// Pipes array
let pipes = [];
const pipeWidth = 60;
const pipeGap = 220;
const pipeSpeed = 2;
let frameCount = 0;

// Hand tracking variables
let handDetected = false;
let handClosed = false;
let previousHandClosed = false;
let flapDetected = false;
let hands;
let camera;

// Initialize MediaPipe Hands
async function initHandTracking() {
    try {
        // First request camera permission explicitly
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        webcam.srcObject = stream;
        
        // Wait for video to be ready
        await new Promise((resolve) => {
            webcam.onloadedmetadata = () => {
                resolve();
            };
        });
        
        document.getElementById('camera-status').textContent = 'Camera: Active';
        document.getElementById('camera-status').style.color = '#4CAF50';
        
        // Initialize MediaPipe Hands
        hands = new Hands({
            locateFile: (file) => {
                return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
            }
        });

        hands.setOptions({
            maxNumHands: 1,
            modelComplexity: 0,
            minDetectionConfidence: 0.3,
            minTrackingConfidence: 0.3
        });

        hands.onResults(onHandResults);
        
        // Start processing frames
        detectHands();
        
    } catch (error) {
        console.error('Camera initialization error:', error);
        document.getElementById('camera-status').textContent = 'Camera: Error - ' + error.message;
        document.getElementById('camera-status').style.color = '#ff6b6b';
        alert('Unable to access camera. Please allow camera permissions and refresh the page.');
    }
}

// Process video frames for hand detection
async function detectHands() {
    if (webcam.readyState === webcam.HAVE_ENOUGH_DATA) {
        await hands.send({ image: webcam });
    }
    requestAnimationFrame(detectHands);
}

// Process hand tracking results
function onHandResults(results) {
    handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);
    
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        handDetected = true;
        document.getElementById('hand-status').textContent = 'Hand: Detected ✓';
        document.getElementById('hand-status').style.color = '#4CAF50';
        
        const landmarks = results.multiHandLandmarks[0];
        
        // Draw hand landmarks
        handCtx.save();
        handCtx.scale(-1, 1);
        handCtx.translate(-handCanvas.width, 0);
        
        // Draw connections
        const connections = [
            [0, 1], [1, 2], [2, 3], [3, 4], // Thumb
            [0, 5], [5, 6], [6, 7], [7, 8], // Index
            [5, 9], [9, 10], [10, 11], [11, 12], // Middle
            [9, 13], [13, 14], [14, 15], [15, 16], // Ring
            [13, 17], [17, 18], [18, 19], [19, 20], // Pinky
            [0, 17] // Palm
        ];
        
        handCtx.strokeStyle = '#00FF00';
        handCtx.lineWidth = 2;
        
        connections.forEach(([start, end]) => {
            const startPoint = landmarks[start];
            const endPoint = landmarks[end];
            handCtx.beginPath();
            handCtx.moveTo(startPoint.x * handCanvas.width, startPoint.y * handCanvas.height);
            handCtx.lineTo(endPoint.x * handCanvas.width, endPoint.y * handCanvas.height);
            handCtx.stroke();
        });
        
        // Draw landmarks
        handCtx.fillStyle = '#FF0000';
        landmarks.forEach((landmark) => {
            handCtx.beginPath();
            handCtx.arc(landmark.x * handCanvas.width, landmark.y * handCanvas.height, 3, 0, 2 * Math.PI);
            handCtx.fill();
        });
        
        handCtx.restore();
        
        // Detect if hand is closed (fist) by checking distance between fingertips and palm
        const wrist = landmarks[0];
        const palmBase = landmarks[9]; // Middle of palm
        const fingerTips = [4, 8, 12, 16, 20]; // Thumb, Index, Middle, Ring, Pinky tips
        
        // Calculate average distance from fingertips to palm base
        let totalDistance = 0;
        fingerTips.forEach(tipIndex => {
            const tip = landmarks[tipIndex];
            const dx = tip.x - palmBase.x;
            const dy = tip.y - palmBase.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            totalDistance += distance;
        });
        const avgDistance = totalDistance / fingerTips.length;
        
        // Hand is closed if average distance is small (fingers are curled in)
        previousHandClosed = handClosed;
        handClosed = avgDistance < 0.15; // Threshold for closed hand
        
        // Detect fist closing (transition from open to closed)
        if (handClosed && !previousHandClosed && gameStarted && !gameOver) {
            flapDetected = true;
        }
        
        // Visual feedback for hand state
        if (handClosed) {
            document.getElementById('hand-status').textContent = 'Hand: Closed (Fist) ✊';
        } else {
            document.getElementById('hand-status').textContent = 'Hand: Open ✋';
        }
    } else {
        handDetected = false;
        document.getElementById('hand-status').textContent = 'Hand: Not detected - Show your palm';
        document.getElementById('hand-status').style.color = '#ff6b6b';
    }
}

// Bird drawing
function drawBird() {
    ctx.save();
    ctx.translate(bird.x + bird.width / 2, bird.y + bird.height / 2);
    ctx.rotate(bird.rotation);
    
    // Draw bird body
    ctx.fillStyle = '#FFD700';
    ctx.beginPath();
    ctx.ellipse(0, 0, bird.width / 2, bird.height / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw wing
    ctx.fillStyle = '#FFA500';
    ctx.beginPath();
    ctx.ellipse(-5, 5, 15, 8, Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw eye
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.arc(10, -5, 6, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = 'black';
    ctx.beginPath();
    ctx.arc(12, -5, 3, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw beak
    ctx.fillStyle = '#FF6347';
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(25, -3);
    ctx.lineTo(25, 3);
    ctx.closePath();
    ctx.fill();
    
    ctx.restore();
}

// Pipe drawing
function drawPipes() {
    pipes.forEach(pipe => {
        // Top pipe
        ctx.fillStyle = '#2ECC71';
        ctx.fillRect(pipe.x, 0, pipeWidth, pipe.top);
        ctx.strokeStyle = '#27AE60';
        ctx.lineWidth = 3;
        ctx.strokeRect(pipe.x, 0, pipeWidth, pipe.top);
        
        // Pipe cap (top)
        ctx.fillRect(pipe.x - 5, pipe.top - 20, pipeWidth + 10, 20);
        ctx.strokeRect(pipe.x - 5, pipe.top - 20, pipeWidth + 10, 20);
        
        // Bottom pipe
        ctx.fillRect(pipe.x, pipe.bottom, pipeWidth, canvas.height - pipe.bottom);
        ctx.strokeRect(pipe.x, pipe.bottom, pipeWidth, canvas.height - pipe.bottom);
        
        // Pipe cap (bottom)
        ctx.fillRect(pipe.x - 5, pipe.bottom, pipeWidth + 10, 20);
        ctx.strokeRect(pipe.x - 5, pipe.bottom, pipeWidth + 10, 20);
    });
}

// Background drawing
function drawBackground() {
    // Sky gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#4ec0ca');
    gradient.addColorStop(1, '#87CEEB');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    drawCloud(100, 80, 40);
    drawCloud(300, 120, 50);
    drawCloud(600, 100, 45);
    
    // Ground
    ctx.fillStyle = '#DEB887';
    ctx.fillRect(0, canvas.height - 50, canvas.width, 50);
    ctx.fillStyle = '#90EE90';
    ctx.fillRect(0, canvas.height - 60, canvas.width, 10);
}

function drawCloud(x, y, size) {
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.arc(x + size * 0.7, y, size * 0.8, 0, Math.PI * 2);
    ctx.arc(x + size * 1.5, y, size, 0, Math.PI * 2);
    ctx.fill();
}

// Update game state
function updateGame() {
    if (!gameStarted || gameOver) return;
    
    // Handle flapping
    if (flapDetected) {
        bird.velocity = bird.jumpStrength;
        flapDetected = false;
    }
    
    // Apply gravity
    bird.velocity += bird.gravity;
    bird.y += bird.velocity;
    
    // Bird rotation based on velocity
    bird.rotation = Math.min(Math.max(bird.velocity * 0.05, -0.5), 0.5);
    
    // Check boundaries
    if (bird.y + bird.height > canvas.height - 50 || bird.y < 0) {
        endGame();
    }
    
    // Generate pipes
    frameCount++;
    if (frameCount % 90 === 0) {
        const topHeight = Math.random() * (canvas.height - pipeGap - 150) + 50;
        pipes.push({
            x: canvas.width,
            top: topHeight,
            bottom: topHeight + pipeGap,
            passed: false
        });
    }
    
    // Update pipes
    pipes.forEach((pipe, index) => {
        pipe.x -= pipeSpeed;
        
        // Check collision
        if (bird.x + bird.width > pipe.x && bird.x < pipe.x + pipeWidth) {
            if (bird.y < pipe.top || bird.y + bird.height > pipe.bottom) {
                endGame();
            }
        }
        
        // Score point
        if (!pipe.passed && pipe.x + pipeWidth < bird.x) {
            pipe.passed = true;
            score++;
            document.getElementById('score').textContent = score;
            
            if (score > highScore) {
                highScore = score;
                localStorage.setItem('highScore', highScore);
                document.getElementById('highScore').textContent = highScore;
            }
        }
        
        // Remove off-screen pipes
        if (pipe.x + pipeWidth < 0) {
            pipes.splice(index, 1);
        }
    });
}

// Draw game
function drawGame() {
    drawBackground();
    drawPipes();
    drawBird();
    
    // Draw score on canvas
    ctx.fillStyle = 'white';
    ctx.font = 'bold 40px Arial';
    ctx.strokeStyle = 'black';
    ctx.lineWidth = 3;
    ctx.strokeText(score, canvas.width / 2, 60);
    ctx.fillText(score, canvas.width / 2, 60);
}

// Game loop
function gameLoop() {
    updateGame();
    drawGame();
    requestAnimationFrame(gameLoop);
}

// Start game
function startGame() {
    if (!handDetected) {
        alert('Please position your hand in front of the camera first!');
        return;
    }
    
    gameStarted = true;
    gameOver = false;
    score = 0;
    pipes = [];
    frameCount = 0;
    bird.y = 300;
    bird.velocity = 0;
    document.getElementById('score').textContent = score;
    document.getElementById('startScreen').classList.add('hidden');
    document.getElementById('gameOverScreen').classList.add('hidden');
}

// End game
function endGame() {
    gameOver = true;
    document.getElementById('finalScore').textContent = score;
    document.getElementById('gameOverScreen').classList.remove('hidden');
}

// Event listeners
document.getElementById('startButton').addEventListener('click', startGame);
document.getElementById('restartButton').addEventListener('click', startGame);

// Keyboard fallback for testing (spacebar)
document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && gameStarted && !gameOver) {
        bird.velocity = bird.jumpStrength;
    }
});

// Initialize
initHandTracking();
gameLoop();
