/**
 * NEMSEC EduOS — Startup Script v1.9.8
 * Starts both frontend and backend together.
 * Copyright © NEMSEC. All Rights Reserved.
 */
const { spawn } = require('child_process');
const path = require('path');
const os = require('os');

// Get local IP address for network access
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const iface of Object.values(interfaces)) {
    for (const config of iface) {
      if (config.family === 'IPv4' && !config.internal) {
        return config.address;
      }
    }
  }
  return 'localhost';
}

const localIP = getLocalIP();

console.log('\n╔════════════════════════════════════════╗');
console.log('║       NEMSEC EduOS v1.9.9.1            ║');
console.log('╚════════════════════════════════════════╝\n');

// Start backend
const backend = spawn('node', ['server.js'], {
  cwd: path.join(__dirname, '../backend'),
  stdio: 'inherit',
  shell: true,
});

// Start frontend (dev mode)
const frontend = spawn('npm', ['run', 'dev', '--', '--host', '0.0.0.0'], {
  cwd: path.join(__dirname, '../frontend'),
  stdio: 'inherit',
  shell: true,
});

setTimeout(() => {
  console.log('\n✅ NEMSEC EduOS is running!\n');
  console.log(`   Local:    http://localhost:5173`);
  console.log(`   Network:  http://${localIP}:5173`);
  console.log('\n   Share the Network address with teachers and sub-admins on the same WiFi.\n');
  console.log('   Press Ctrl+C to stop.\n');
}, 3000);

process.on('SIGINT', () => {
  backend.kill();
  frontend.kill();
  process.exit();
});
