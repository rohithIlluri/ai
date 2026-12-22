// Connect to the server
window.socket = io(window.location.origin, {
  reconnectionAttempts: 5,
  timeout: 10000,
  transports: ['websocket'],
  upgrade: false
});

// Function to monitor connection latency
function startPingInterval() {
  if (window.pingInterval) {
    clearInterval(window.pingInterval);
  }
  
  window.pingInterval = setInterval(() => {
    const start = Date.now();
    window.socket.emit('ping', () => {
      const duration = Date.now() - start;
      console.log(`Current latency: ${duration}ms`);
    });
  }, 5000); // Check every 5 seconds
}

// Connection status handling
window.socket.on('connect', () => {
  console.log('Connected to server');
  
  // Request game state immediately upon connection
  window.socket.emit('requestGameState');
  
  // Set up ping interval for latency monitoring
  startPingInterval();
  
  // Try to reconnect to previous session if available
  if (window.sessionId && window.playerId) {
      console.log(`Attempting to reconnect to session ${window.sessionId} as player ${window.playerId}`);
      window.socket.emit('reconnect', {
          sessionId: window.sessionId,
          playerId: window.playerId,
          name: window.playerName
      });
  }
});

// Three.js setup
let scene, camera, renderer, controls;
let playerMeshes = {}; // Store player 3D objects
let bulletMeshes = []; // Store bullet 3D objects
let powerUpMeshes = []; // Store power-up 3D objects
let terrainMesh; // Store terrain mesh
let skybox; // Store skybox
let playerModel; // Player model template
let bulletModel; // Bullet model template

// Camera settings
let cameraMode = 'TPP'; // Start in TPP mode
const TPP_DISTANCE = 8; // Distance behind player in TPP
const TPP_HEIGHT = 4; // Height above player in TPP
const FPP_HEIGHT = 2.8; // Eye level height in FPP mode
let orbitControls; // For TPP mode
let cameraFOV = 75; // Default field of view
let cameraSmoothing = 0.4; // Camera position smoothing factor

// Game state
let gameState = {
    players: {},
    bullets: [],
    powerUps: [],
    mapRadius: 1000,
    gamePhase: 'waiting'
};
window.playerId = null;
window.sessionId = null;

// Initialize Three.js
function initThreeJS() {
    try {
        // Check if THREE is available
        if (typeof THREE === 'undefined') {
            console.error('THREE is not defined. Make sure Three.js is loaded correctly.');
            alert('Failed to load 3D graphics library. Please check your internet connection and try again.');
            return false;
        }
        
        // Create scene
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x87CEEB); // Sky blue background
        
        // Create camera
        camera = new THREE.PerspectiveCamera(cameraFOV, window.innerWidth / window.innerHeight, 0.1, 2000);
        camera.position.set(0, 5, 10);
        
        // Create renderer with error handling
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true });
            renderer.setSize(window.innerWidth, window.innerHeight);
            renderer.shadowMap.enabled = true;
            document.body.appendChild(renderer.domElement);
        } catch (rendererError) {
            console.error('Error creating WebGL renderer:', rendererError);
            alert('Your browser does not support WebGL properly. Please try a different browser.');
            return false;
        }
        
        // Add ambient light
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        scene.add(ambientLight);
        
        // Add directional light (sun)
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(100, 100, 50);
        directionalLight.castShadow = true;
        scene.add(directionalLight);
        
        // Add window resize handler
        window.addEventListener('resize', onWindowResize, false);
        
        console.log('Three.js initialized successfully');
        return true;
    } catch (error) {
        console.error('Error initializing Three.js:', error);
        alert('Failed to initialize 3D graphics. Please try a different browser or check your internet connection.');
        return false;
    }
}

// Set up controls for camera and movement
function setupControls() {
    try {
        // Check if OrbitControls is available
        if (typeof THREE.OrbitControls === 'undefined') {
            console.error('THREE.OrbitControls is not defined. Make sure the script is loaded correctly.');
            // Create a dummy orbitControls object to prevent errors
            orbitControls = {
                enabled: false,
                update: function() {},
                target: new THREE.Vector3()
            };
            return true; // Continue with the game even without proper controls
        }
        
        // Create orbit controls for TPP mode
        orbitControls = new THREE.OrbitControls(camera, renderer.domElement);
        orbitControls.enableDamping = true;
        orbitControls.dampingFactor = 0.05;
        orbitControls.screenSpacePanning = false;
        orbitControls.minDistance = 5;
        orbitControls.maxDistance = 15;
        orbitControls.maxPolarAngle = Math.PI / 2;
        
        // Disable orbit controls initially
        orbitControls.enabled = false;
        
        return true;
    } catch (error) {
        console.error('Error setting up controls:', error);
        return false;
    }
}

// Handle window resize
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// Create a simple terrain
function createTerrain() {
    const geometry = new THREE.PlaneGeometry(2000, 2000, 32, 32);
    const material = new THREE.MeshStandardMaterial({ 
        color: 0x4CAF50,
        roughness: 0.8,
        metalness: 0.2
    });
    terrainMesh = new THREE.Mesh(geometry, material);
    terrainMesh.rotation.x = -Math.PI / 2;
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);
    
    // Add some random hills to the terrain
    const vertices = terrainMesh.geometry.attributes.position.array;
    for (let i = 0; i < vertices.length; i += 3) {
        // Skip the edges to keep a flat border
        const x = vertices[i];
        const z = vertices[i + 2];
        const distanceFromCenter = Math.sqrt(x * x + z * z);
        
        if (distanceFromCenter < 900) {
            // Add some random height, higher near the center
            const heightFactor = 1 - (distanceFromCenter / 900);
            vertices[i + 1] = Math.random() * 20 * heightFactor;
        }
    }
    
    terrainMesh.geometry.computeVertexNormals();
    
    // Create a simple skybox
    const skyGeometry = new THREE.BoxGeometry(1800, 1800, 1800);
    const skyMaterials = [
        new THREE.MeshBasicMaterial({ color: 0x87CEEB, side: THREE.BackSide }), // Right
        new THREE.MeshBasicMaterial({ color: 0x87CEEB, side: THREE.BackSide }), // Left
        new THREE.MeshBasicMaterial({ color: 0x6CA6CD, side: THREE.BackSide }), // Top (darker blue)
        new THREE.MeshBasicMaterial({ color: 0x4CAF50, side: THREE.BackSide }), // Bottom (green)
        new THREE.MeshBasicMaterial({ color: 0x87CEEB, side: THREE.BackSide }), // Front
        new THREE.MeshBasicMaterial({ color: 0x87CEEB, side: THREE.BackSide })  // Back
    ];
    skybox = new THREE.Mesh(skyGeometry, skyMaterials);
    scene.add(skybox);
}

// Create a simple player model
function createPlayerModel() {
    const group = new THREE.Group();
    
    // Body
    const bodyGeometry = new THREE.BoxGeometry(1, 1.5, 1);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x3498db });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 0.75;
    body.castShadow = true;
    group.add(body);
    
    // Head
    const headGeometry = new THREE.SphereGeometry(0.4, 16, 16);
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0xecf0f1 });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.y = 1.85;
    head.castShadow = true;
    group.add(head);
    
    // Gun
    const gunGeometry = new THREE.BoxGeometry(0.2, 0.2, 1);
    const gunMaterial = new THREE.MeshStandardMaterial({ color: 0x34495e });
    const gun = new THREE.Mesh(gunGeometry, gunMaterial);
    gun.position.set(0.6, 0.9, 0.5);
    gun.castShadow = true;
    group.add(gun);
    
    return group;
}

// Create a simple bullet model
function createBulletModel() {
    const geometry = new THREE.SphereGeometry(0.1, 8, 8);
    const material = new THREE.MeshBasicMaterial({ color: 0xffff00 });
    return new THREE.Mesh(geometry, material);
}

// Load game assets
function loadGameAssets() {
    return new Promise((resolve) => {
        // Update loading progress
        updateLoadingProgress(20);
        
        // Create terrain
        createTerrain();
        updateLoadingProgress(40);
        
        // Create player model template
        playerModel = createPlayerModel();
        updateLoadingProgress(60);
        
        // Create bullet model template
        bulletModel = createBulletModel();
        updateLoadingProgress(80);
        
        // Simulate loading delay for demonstration
        setTimeout(() => {
            updateLoadingProgress(100);
            resolve();
        }, 1000);
    });
}

// Update loading progress bar
function updateLoadingProgress(percent) {
    if (window.loadingProgress) {
        window.loadingProgress.style.width = `${percent}%`;
    }
}

// Initialize game
async function initGame() {
    console.log('Initializing game...');
    
    // Initialize Three.js
    if (!initThreeJS()) {
        console.error('Failed to initialize Three.js');
        return;
    }
    
    // Set up controls
    if (!setupControls()) {
        console.error('Failed to set up controls');
        return;
    }
    
    // Load game assets
    try {
        await loadGameAssets();
        console.log('Game assets loaded successfully');
    } catch (error) {
        console.error('Error loading game assets:', error);
        alert('Failed to load game assets. Please try again.');
        return;
    }
    
    // Hide loading screen
    if (window.loadingScreen) {
        window.loadingScreen.style.display = 'none';
    }
    
    // Set up join game functionality
    setupJoinGame();
    
    // Start animation loop
    animate();
    
    console.log('Game initialized successfully');
}

// Set up join game functionality
function setupJoinGame() {
    // Make joinGame function available globally
    window.joinGame = function() {
        console.log('Joining game as', window.playerName);
        
        // Emit join event to server
        window.socket.emit('joinGame', {
            name: window.playerName
        });
    };
    
    // Handle join button click
    const joinButton = document.getElementById('joinButton');
    if (joinButton) {
        console.log('Join button element:', joinButton);
        
        // Use onclick property directly
        joinButton.onclick = function() {
            console.log('Join button clicked');
            
            // Check if name is entered
            const name = window.nameInput ? window.nameInput.value.trim() : '';
            if (!name) {
                alert('Please enter your name to join the game.');
                return;
            }
            
            // Store player name
            window.playerName = name;
            
            // Hide join screen
            const joinScreen = document.getElementById('joinScreen');
            if (joinScreen) {
                joinScreen.style.display = 'none';
            }
            
            // Join the game
            if (window.joinGame) {
                window.joinGame();
            }
        };
    }
    
    // Allow pressing Enter to join
    if (window.nameInput) {
        window.nameInput.onkeypress = function(event) {
            if (event.key === 'Enter') {
                if (joinButton) {
                    joinButton.click();
                }
            }
        };
    }
}

// Animation loop
function animate() {
    requestAnimationFrame(animate);
    
    // Update orbit controls if enabled
    if (orbitControls && orbitControls.enabled) {
        orbitControls.update();
    }
    
    // Render scene
    if (renderer) {
        renderer.render(scene, camera);
    }
}

// Initialize the game when the page loads
document.addEventListener('DOMContentLoaded', function() {
    console.log('DOM content loaded, initializing game...');
    initGame();
}); 