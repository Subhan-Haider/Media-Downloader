const http = require('http');
const { exec } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

const PORT = process.env.WEBHOOK_PORT || 8080; // The port your webhook listens on

const server = http.createServer((req, res) => {
    // We only care about POST requests sent to the /webhook URL
    if (req.method === 'POST' && (req.url === '/webhook' || req.url === '/')) {
        console.log('Received push notification from GitHub!');

        // 1. Tell GitHub we received the request successfully
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('Webhook received! Updating server...\n');

        // 2. Run update commands to pull code, build Rust binary, build Next.js, and restart services
        const updateCommand = `
            git pull origin main && 
            npm install && 
            npm run rust:build && 
            npm run build && 
            (pm2 restart ecosystem.config.js || pm2 restart all || pm2 restart my-next-app)
        `;

        exec(updateCommand, { cwd: rootDir }, (error, stdout, stderr) => {
            if (error) {
                console.error(`Error during update: ${error.message}`);
                return;
            }
            if (stderr) {
                console.error(`Update stderr: ${stderr}`);
            }
            console.log(`Update output:\n${stdout}`);
            console.log('Server successfully updated!');
        });

    } else {
        // Ignore any other requests to this port
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
    }
});

server.listen(PORT, () => {
    console.log(`Webhook listener is running on port ${PORT}...`);
});
