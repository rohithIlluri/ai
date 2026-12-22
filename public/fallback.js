// Simple fallback script that doesn't use Three.js
console.log('Loading fallback.js - simplified version without 3D graphics');

// Connect to the server if socket.io is available
try {
    if (!window.socket) {
        window.socket = io(window.location.origin, {
            reconnectionAttempts: 5,
            timeout: 10000,
            transports: ['websocket'],
            upgrade: false
        });
    }
    
    window.socket.on('connect', () => {
        console.log('Connected to server in fallback mode');
    });
    
    window.socket.on('connect_error', (error) => {
        console.error('Connection error in fallback mode:', error);
    });
} catch (e) {
    console.error('Failed to initialize socket.io:', e);
}

// Hide loading screen and show join screen immediately
const loadingScreen = document.getElementById('loadingScreen');
const joinScreen = document.getElementById('joinScreen');

if (loadingScreen) {
    loadingScreen.style.display = 'none';
}

if (joinScreen) {
    joinScreen.style.display = 'flex';
}

// Set up join button functionality
function setupJoinButton() {
    console.log('Setting up join button in fallback mode...');
    
    // Add event listener for join button
    const joinButton = document.getElementById('joinButton');
    const nameInput = document.getElementById('nameInput');
    
    console.log('Fallback - Join button element:', joinButton);
    console.log('Fallback - Name input element:', nameInput);
    
    if (joinButton) {
        console.log('Fallback - Adding click event listener to join button');
        
        joinButton.onclick = function() {
            console.log('Fallback - Join button clicked!');
            const playerName = nameInput ? nameInput.value.trim() : '';
            
            if (!playerName) {
                alert('Please enter a name to join the game.');
                return;
            }
            
            console.log('Fallback - Player name:', playerName);
            
            // Hide join screen
            if (joinScreen) {
                joinScreen.style.display = 'none';
            }
            
            // Try to join the game if socket is available
            if (window.socket) {
                window.socket.emit('joinGame', { name: playerName });
            }
            
            // Use the showSimpleGameInterface function if available
            if (typeof showSimpleGameInterface === 'function') {
                showSimpleGameInterface(playerName);
            } else {
                // Fallback to our own implementation
                showFallbackGameInterface(playerName);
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
        
        console.log('Fallback - Join button setup complete');
    } else {
        console.error('Fallback - Join button not found in the DOM');
    }
}

// Show a fallback game interface
function showFallbackGameInterface(playerName) {
    const gameContainer = document.getElementById('gameContainer');
    if (gameContainer) {
        const fallbackUI = document.createElement('div');
        fallbackUI.style.position = 'absolute';
        fallbackUI.style.top = '0';
        fallbackUI.style.left = '0';
        fallbackUI.style.width = '100%';
        fallbackUI.style.height = '100%';
        fallbackUI.style.backgroundColor = '#2c3e50';
        fallbackUI.style.color = 'white';
        fallbackUI.style.display = 'flex';
        fallbackUI.style.flexDirection = 'column';
        fallbackUI.style.justifyContent = 'center';
        fallbackUI.style.alignItems = 'center';
        fallbackUI.style.padding = '20px';
        fallbackUI.style.textAlign = 'center';
        
        fallbackUI.innerHTML = `
            <h1 style="color: #f39c12; margin-bottom: 20px;">Battle Royale - Fallback Mode</h1>
            <p style="font-size: 18px; margin-bottom: 20px;">Welcome, ${playerName}!</p>
            <p style="font-size: 16px; margin-bottom: 30px;">The 3D game could not be loaded in your browser.</p>
            <p style="font-size: 14px; margin-bottom: 10px;">Possible reasons:</p>
            <ul style="text-align: left; margin-bottom: 30px;">
                <li>Your browser doesn't support WebGL</li>
                <li>3D graphics are disabled in your browser</li>
                <li>Your device doesn't support 3D acceleration</li>
            </ul>
            <button id="tryAgainButton" style="padding: 10px 20px; background-color: #f39c12; color: white; border: none; border-radius: 5px; cursor: pointer;">Try Again</button>
        `;
        
        gameContainer.appendChild(fallbackUI);
        
        // Add event listener for try again button
        setTimeout(function() {
            const tryAgainButton = document.getElementById('tryAgainButton');
            if (tryAgainButton) {
                tryAgainButton.onclick = function() {
                    window.location.reload();
                };
            }
        }, 100);
    }
}

// Try to set up the join button now
setupJoinButton();

// Also try again after a short delay to ensure DOM is loaded
setTimeout(setupJoinButton, 1000);

console.log('Fallback script loaded successfully'); 