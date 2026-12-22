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
  if (sessionId && playerId) {
      console.log(`Attempting to reconnect to session ${sessionId} as player ${playerId}`);
      window.socket.emit('reconnect', {
          sessionId: sessionId,
          playerId: playerId,
          name: playerName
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
let playerId = null;
let playerName = '';
let sessionId = null;

// UI elements
let loadingScreen = document.getElementById('loadingScreen');
let loadingProgress = document.getElementById('loadingProgress');
let joinScreen = document.getElementById('joinScreen');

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
        orbitControls.minDistance = 5;
        orbitControls.maxDistance = 15;
        orbitControls.enabled = false; // Start with orbit controls disabled
        
        console.log('Controls set up successfully');
        return true;
    } catch (error) {
        console.error('Error setting up controls:', error);
        // Create a dummy orbitControls object to prevent errors
        orbitControls = {
            enabled: false,
            update: function() {},
            target: new THREE.Vector3()
        };
        return true; // Continue with the game even without proper controls
    }
}

// Handle window resize
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// Check WebGL support
function checkWebGLSupport() {
    try {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
        
        if (!gl) {
            console.error('WebGL not supported');
            return false;
        }
        
        return true;
    } catch (e) {
        console.error('Error checking WebGL support:', e);
        return false;
    }
}

// Set up mouse wheel zoom
function setupMouseWheelZoom() {
    if (!renderer || !renderer.domElement) {
        console.error('Cannot set up mouse wheel zoom: renderer not initialized');
        return;
    }
    
    renderer.domElement.addEventListener('wheel', (e) => {
        if (cameraMode === 'TPP' && orbitControls && orbitControls.enabled) {
            // Adjust camera smoothing based on zoom level
            const zoomLevel = camera.position.distanceTo(orbitControls.target);
            cameraSmoothing = 0.3 + (zoomLevel / 30); // Adjust smoothing based on distance
            cameraSmoothing = Math.min(Math.max(cameraSmoothing, 0.2), 0.6); // Clamp between 0.2 and 0.6
        }
    });
}

// Create a simple terrain
function createTerrain() {
    // Create a large ground plane
    const groundGeometry = new THREE.CircleGeometry(gameState.mapRadius, 64);
    const groundMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x3a7e4f, // Green color for grass
        roughness: 0.8,
        metalness: 0.2
    });
    terrainMesh = new THREE.Mesh(groundGeometry, groundMaterial);
    terrainMesh.rotation.x = -Math.PI / 2; // Rotate to be flat on XZ plane
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);
}

// Create a simple skybox
function createSkybox() {
    const skyGeometry = new THREE.BoxGeometry(10000, 10000, 10000);
    const skyMaterials = [
        new THREE.MeshBasicMaterial({ color: 0x87CEEB, side: THREE.BackSide }), // Right
        new THREE.MeshBasicMaterial({ color: 0x87CEEB, side: THREE.BackSide }), // Left
        new THREE.MeshBasicMaterial({ color: 0x87CEEB, side: THREE.BackSide }), // Top
        new THREE.MeshBasicMaterial({ color: 0x87CEEB, side: THREE.BackSide }), // Bottom
        new THREE.MeshBasicMaterial({ color: 0x87CEEB, side: THREE.BackSide }), // Front
        new THREE.MeshBasicMaterial({ color: 0x87CEEB, side: THREE.BackSide })  // Back
    ];
    skybox = new THREE.Mesh(skyGeometry, skyMaterials);
    scene.add(skybox);
}

// Create a simple player model
function createPlayerModel() {
    // Create a group to hold all parts of the player
    const playerGroup = new THREE.Group();
    
    // Create body (torso)
    const bodyGeometry = new THREE.BoxGeometry(2, 3, 1);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x3498db });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 1.5;
    playerGroup.add(body);
    
    // Create head
    const headGeometry = new THREE.SphereGeometry(0.8, 16, 16);
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0xf1c40f });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.y = 3.5;
    playerGroup.add(head);
    
    return playerGroup;
}

// Add sound system with dummy functions
function initSoundSystem() {
    console.log('Initializing sound system with dummy sounds');
    
    // Create dummy sound functions that do nothing
    window.loadSound = function(name, url) {
        console.log(`Skipping loading of sound: ${name} (${url})`);
    };
    
    window.playSound = function(name, volume = 1.0) {
        console.log(`Playing dummy sound: ${name} (volume: ${volume})`);
        return null;
    };
    
    console.log('Sound system initialized with dummy sounds');
}

// Load game assets
function loadAssets() {
    console.log('Starting asset loading process');
    
    return new Promise((resolve) => {
        try {
            // Create models
            playerModel = createPlayerModel();
            
            // Create a simple bullet model
            const bulletGeometry = new THREE.SphereGeometry(0.5, 8, 8);
            const bulletMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
            bulletModel = new THREE.Mesh(bulletGeometry, bulletMaterial);
            
            console.log('Basic models created');
        } catch (error) {
            console.error('Error in asset loading:', error);
        }
        
        // Always proceed after a short delay
        setTimeout(() => {
            console.log('Completing asset loading process');
            if (loadingScreen) loadingScreen.style.display = 'none';
            if (joinScreen) joinScreen.style.display = 'flex';
            resolve();
        }, 1000);
    });
}

// Initialize the game
function init() {
    try {
        console.log('Starting game initialization...');
        
        // Check WebGL support first
        if (!checkWebGLSupport()) {
            alert('Your browser does not support WebGL, which is required to run this game. Please try a different browser.');
            return;
        }
        
        // Show loading screen
        if (loadingScreen) {
            loadingScreen.style.display = 'flex';
        } else {
            console.error('Loading screen element not found');
        }
        
        // Initialize Three.js
        const threeJsInitialized = initThreeJS();
        if (!threeJsInitialized) {
            console.error('Failed to initialize Three.js, aborting game initialization');
            if (loadingScreen) loadingScreen.style.display = 'none';
            return;
        }
        
        // Set up controls after Three.js is initialized
        setupControls();
        
        // Set up mouse wheel zoom - skip if it fails
        try {
            setupMouseWheelZoom();
        } catch (error) {
            console.warn('Failed to set up mouse wheel zoom, continuing anyway:', error);
        }
        
        // Create terrain and skybox - skip if they fail
        try {
            createTerrain();
        } catch (error) {
            console.warn('Failed to create terrain, continuing anyway:', error);
        }
        
        try {
            createSkybox();
        } catch (error) {
            console.warn('Failed to create skybox, continuing anyway:', error);
        }
        
        // Skip directly to showing join screen
        console.log('Skipping asset loading, showing join screen directly');
        if (loadingScreen) loadingScreen.style.display = 'none';
        if (joinScreen) joinScreen.style.display = 'flex';
        console.log('Game initialization complete');
        
    } catch (error) {
        console.error('Fatal error during game initialization:', error);
        alert('An error occurred while initializing the game. Please try refreshing the page.');
        if (loadingScreen) loadingScreen.style.display = 'none';
    }
}

// Call sound system initialization
initSoundSystem();

// Initialize the game
init();

// Set up event listeners for UI elements immediately
function setupJoinButton() {
    console.log('Setting up join button...');
    
    // Join button event listener
    const joinButton = document.getElementById('joinButton');
    const nameInput = document.getElementById('nameInput');
    
    console.log('Join button element:', joinButton);
    console.log('Name input element:', nameInput);
    
    if (joinButton) {
        console.log('Adding click event listener to join button');
        
        joinButton.onclick = function() {
            console.log('Join button clicked!');
            const name = nameInput ? nameInput.value.trim() : '';
            
            if (!name) {
                alert('Please enter your name to join the game.');
                return;
            }
            
            console.log('Join button clicked, player name:', name);
            playerName = name;
            
            // Hide join screen
            if (joinScreen) {
                joinScreen.style.display = 'none';
            }
            
            // Emit join event to server
            window.socket.emit('joinGame', { name: playerName });
            
            // Use the showSimpleGameInterface function if available
            if (typeof window.showSimpleGameInterface === 'function') {
                window.showSimpleGameInterface(playerName);
            } else {
                // Show a message while waiting for server response
                alert('Joining game as ' + playerName + '...\n\nNote: The full game functionality is not implemented in this simplified version.');
            }
        };
        
        // Also allow pressing Enter in the name input to join
        if (nameInput) {
            nameInput.onkeypress = function(event) {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    joinButton.click();
                }
            };
        }
        
        console.log('Join button setup complete');
    } else {
        console.error('Join button not found in the DOM');
    }
}

// Try to set up the join button now
setupJoinButton();

// Also try again after a short delay to ensure DOM is loaded
setTimeout(setupJoinButton, 1000); 