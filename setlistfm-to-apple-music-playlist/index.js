const https = require('https');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
require('dotenv').config(); // Load environment variables from .env
const inquirer = require('inquirer');
const prompt = inquirer.default ? inquirer.default.prompt : inquirer.prompt;
const { spawn } = require('child_process');

// Helper to get chalk (ESM) in CommonJS
let chalk;
async function getChalk() {
    if (!chalk) {
        chalk = (await import('chalk')).default;
    }
    return chalk;
}

class SetlistToAppleMusicConverter {
    constructor(config) {
        this.teamId = config.teamId;
        this.keyId = config.keyId;
        this.privateKey = config.privateKey;
        this.setlistFmApiKey = config.setlistFmApiKey;
        this.userToken = null;
    }

    // Generate JWT token for Apple Music API
    generateJWT() {
        const payload = {
            iss: this.teamId,
            iat: Math.floor(Date.now() / 1000),
            exp: Math.floor(Date.now() / 1000) + (6 * 30 * 24 * 60 * 60) // 6 months
        };

        return jwt.sign(payload, this.privateKey, {
            algorithm: 'ES256',
            keyid: this.keyId
        });
    }

    // Extract setlist ID from URL
    extractSetlistId(url) {
        const match = url.match(/setlist\.fm\/setlist\/.*?-([a-f0-9]+)\.html/);
        return match ? match[1] : null;
    }

    // Fetch setlist data from Setlist.fm API
    async fetchSetlist(setlistId) {
        return new Promise((resolve, reject) => {
            const options = {
                hostname: 'api.setlist.fm',
                path: `/rest/1.0/setlist/${setlistId}`,
                method: 'GET',
                headers: {
                    'x-api-key': this.setlistFmApiKey,
                    'Accept': 'application/json',
                    'User-Agent': 'SetlistToAppleMusic/1.0'
                }
            };

            const req = https.request(options, (res) => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    try {
                        const setlist = JSON.parse(data);
                        resolve(setlist);
                    } catch (error) {
                        reject(new Error('Failed to parse setlist data'));
                    }
                });
            });

            req.on('error', reject);
            req.end();
        });
    }

    // Extract songs from setlist data
    extractSongs(setlistData) {
        const songs = [];
        
        if (setlistData.sets && setlistData.sets.set) {
            setlistData.sets.set.forEach(set => {
                if (set.song) {
                    set.song.forEach(song => {
                        if (song.name) {
                            songs.push({
                                title: song.name,
                                artist: setlistData.artist.name
                            });
                        }
                    });
                }
            });
        }

        // Also check for encore
        if (setlistData.sets && setlistData.sets.encore) {
            setlistData.sets.encore.forEach(encore => {
                if (encore.song) {
                    encore.song.forEach(song => {
                        if (song.name) {
                            songs.push({
                                title: song.name,
                                artist: setlistData.artist.name
                            });
                        }
                    });
                }
            });
        }

        return songs;
    }

    // Search for a song in Apple Music
    async searchSong(song, developerToken) {
        return new Promise((resolve, reject) => {
            const query = encodeURIComponent(`${song.title} ${song.artist}`);
            const options = {
                hostname: 'api.music.apple.com',
                path: `/v1/catalog/us/search?term=${query}&types=songs&limit=1`,
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${developerToken}`,
                    'Music-User-Token': this.userToken
                }
            };

            const req = https.request(options, (res) => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    try {
                        const results = JSON.parse(data);
                        if (results.status && results.status !== 200) {
                            // Apple Music API error
                            reject(new Error(`Apple Music API error (searchSong): ${results.status} ${results.title || ''} - ${results.detail || ''}`));
                            return;
                        }
                        if (results.results && results.results.songs && results.results.songs.data.length > 0) {
                            resolve(results.results.songs.data[0]);
                        } else {
                            console.log(`Song not found: ${song.title} by ${song.artist}`);
                            resolve(null);
                        }
                    } catch (error) {
                        reject(error);
                    }
                });
            });

            req.on('error', reject);
            req.end();
        });
    }

    // Create playlist in Apple Music
    async createPlaylist(playlistName, songIds, developerToken) {
        const playlistData = {
            attributes: {
                name: playlistName,
                description: `Created from Setlist.fm`
            },
            relationships: {
                tracks: {
                    data: songIds.map(id => ({
                        id: id,
                        type: 'songs'
                    }))
                }
            }
        };

        const postData = JSON.stringify(playlistData);
        console.log('Apple Music API playlist creation data:', postData);

        const response = await fetch('https://api.music.apple.com/v1/me/library/playlists', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${developerToken}`,
                'Music-User-Token': this.userToken,
                'Content-Type': 'application/json',
                'Accept-Encoding': 'identity'
            },
            body: postData
        });

        const raw = await response.text();
        console.log('Raw Apple Music API response:', raw);
        let result;
        try {
            result = JSON.parse(raw);
        } catch (err) {
            throw new Error('Apple Music API did not return valid JSON: ' + raw);
        }
        if (result.errors && result.errors.length > 0) {
            throw new Error(`Apple Music API error (createPlaylist): ${JSON.stringify(result.errors)}`);
        }
        if (response.status < 200 || response.status >= 300) {
            throw new Error(`Apple Music API returned status ${response.status}: ${raw}`);
        }
        return result;
    }

    // Main conversion process
    async convertSetlistToPlaylist(setlistUrl, playlistName) {
        try {
            console.log('Starting conversion process...');
            
            // Fetch setlist data
            console.log('Fetching setlist data...');
            const setlistData = await this.fetchSetlist(setlistUrl);
            console.log(`Found setlist: ${setlistData.artist.name} - ${setlistData.venue.name}`);

            // Extract songs
            let songs = this.extractSongs(setlistData);
            console.log(`Found ${songs.length} songs in setlist`);

            // Fetch setlist data to get event details for playlist name
            const eventDateRaw = setlistData.eventDate || 'Unknown Date';
            // Reformat date from 'DD-MM-YYYY' to 'M/D/YY'
            let eventDate = 'Unknown Date';
            const dateMatch = eventDateRaw.match(/^(\d{2})-(\d{2})-(\d{4})$/);
            if (dateMatch) {
                const month = String(parseInt(dateMatch[2], 10));
                const day = String(parseInt(dateMatch[1], 10));
                const year = dateMatch[3].slice(-2);
                eventDate = `${month}/${day}/${year}`;
            }
            const eventCity = (setlistData.venue && setlistData.venue.city && setlistData.venue.city.name) ? setlistData.venue.city.name : 'Unknown City';
            const artistName = (setlistData.artist && setlistData.artist.name) ? setlistData.artist.name : 'Unknown Artist';
            const defaultPlaylistName = `Set List (${eventDate} - ${eventCity}) ${artistName}`;
            const { playlistName } = await prompt([
                {
                    type: 'input',
                    name: 'playlistName',
                    message: `Enter a name for your Apple Music playlist (press Enter to use default):`,
                    default: defaultPlaylistName
                }
            ]);
            const finalPlaylistName = playlistName && playlistName.trim() ? playlistName.trim() : defaultPlaylistName;

            // Generate Apple Music JWT
            const developerToken = this.generateJWT();

            // Search for songs in Apple Music and collect IDs
            console.log('Searching for songs in Apple Music...');
            const foundSongs = [];
            for (const song of songs) {
                const appleMusicSong = await this.searchSong(song, developerToken);
                if (appleMusicSong) {
                    foundSongs.push(appleMusicSong.id);
                    console.log(`✓ Found: ${song.title}`);
                } else {
                    console.log(`✗ Not found: ${song.title}`);
                }
                // Add delay to avoid rate limiting
                await new Promise(resolve => setTimeout(resolve, 100));
            }

            if (foundSongs.length === 0) {
                throw new Error('No songs found in Apple Music');
            }

            console.log('Setlist data:', setlistData);

            // Create playlist
            console.log(`Creating playlist with ${foundSongs.length} songs...`);
            const playlist = await this.createPlaylist(finalPlaylistName, foundSongs, developerToken);
            
            console.log('Playlist created successfully!');
            console.log(`Playlist name: ${finalPlaylistName}`);
            console.log(`Songs added: ${foundSongs.length}/${songs.length}`);
            
            return playlist;

        } catch (error) {
            console.error('Error:', error.message);
            throw error;
        }
    }

    // Set user token (required for library operations)
    setUserToken(token) {
        this.userToken = token;
    }
}

// Find the first .p8 file in the root directory
function findPrivateKeyFile() {
    const files = fs.readdirSync(__dirname);
    const p8Files = files.filter(file => file.endsWith('.p8'));
    if (p8Files.length === 0) {
        throw new Error('No .p8 private key file found in the project root.');
    }
    return path.join(__dirname, p8Files[0]);
}

let privateKey;
try {
    const privateKeyPath = findPrivateKeyFile();
    privateKey = fs.readFileSync(privateKeyPath, 'utf8');
} catch (err) {
    console.error('Failed to load Apple private key:', err.message);
    process.exit(1);
}

const config = {
    teamId: process.env.APPLE_TEAM_ID,
    keyId: process.env.APPLE_KEY_ID,
    privateKey: privateKey, // Contents of .p8 file
    setlistFmApiKey: process.env.SETLISTFM_API_KEY
};

let openUrl;
async function getOpenUrl() {
    if (!openUrl) {
        openUrl = (await import('open')).default;
    }
    return openUrl;
}

async function startAuthWebServer(developerToken, basePort = 3000, maxAttempts = 10) {
    const serverPath = path.join(__dirname, 'auth-web', 'server.js');
    let port = basePort;
    let child;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
            child = spawn('node', [serverPath, developerToken, port], {
                env: { ...process.env, APPLE_DEVELOPER_TOKEN: developerToken, PORT: port },
                stdio: 'inherit',
                detached: true
            });
            // Wait for server to start or fail
            await new Promise((resolve, reject) => {
                setTimeout(resolve, 1000);
            });
            // Try to fetch the root page to confirm server is up
            try {
                const res = await fetch(`http://localhost:${port}/`);
                if (res.ok) {
                    // Open the browser to the auth page
                    await (await getOpenUrl())(`http://localhost:${port}/`);
                    return { child, port };
                }
            } catch (e) {
                // If EADDRINUSE, try next port
            }
        } catch (e) {
            // Ignore and try next port
        }
        port++;
    }
    throw new Error('Failed to start auth server on any port.');
}

async function pollForUserToken({ port, interval = 1000, timeout = 120000 } = {}) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
        try {
            const res = await fetch(`http://localhost:${port}/token`);
            if (res.ok) {
                const data = await res.json();
                if (data.token && data.token.length > 10) {
                    return data.token;
                }
            }
        } catch (e) {
            // Ignore connection errors, just retry
        }
        await new Promise(res => setTimeout(res, interval));
    }
    throw new Error('Timed out waiting for user token.');
}

// Usage example
async function main() {
    // Validate configuration
    if (!config.teamId || !config.keyId || !config.privateKey || !config.setlistFmApiKey) {
        const chalk = await getChalk();
        console.error(chalk.red('Missing required environment variables:'));
        console.error('- APPLE_TEAM_ID');
        console.error('- APPLE_KEY_ID');
        console.error('- SETLISTFM_API_KEY');
        process.exit(1);
    }

    const converter = new SetlistToAppleMusicConverter(config);

    // Prompt for setlist.fm setlist URL with better feedback (only once)
    let setlistUrl, setlistId;
    while (true) {
        const response = await prompt([
            {
                type: 'input',
                name: 'setlistUrl',
                message: 'Paste the setlist.fm setlist URL:',
                validate: input =>
                    /^https?:\/\/www\.setlist\.fm\/setlist\/.+/.test(input)
                        ? true
                        : 'Please enter a valid setlist.fm setlist URL.'
            }
        ]);
        setlistUrl = response.setlistUrl;
        setlistId = converter.extractSetlistId(setlistUrl);
        if (setlistId) break;
        const chalk = await getChalk();
        console.log(chalk.red('Could not extract setlist ID from the provided URL. Please provide a valid setlist.fm setlist URL.'));
    }

    // Fetch setlist data to get event details for playlist name
    const setlistData = await converter.fetchSetlist(setlistId);
    const eventDateRaw = setlistData.eventDate || 'Unknown Date';
    // Reformat date from 'DD-MM-YYYY' to 'M/D/YY'
    let eventDate = 'Unknown Date';
    const dateMatch = eventDateRaw.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (dateMatch) {
        const month = String(parseInt(dateMatch[2], 10));
        const day = String(parseInt(dateMatch[1], 10));
        const year = dateMatch[3].slice(-2);
        eventDate = `${month}/${day}/${year}`;
    }
    const eventCity = (setlistData.venue && setlistData.venue.city && setlistData.venue.city.name) ? setlistData.venue.city.name : 'Unknown City';
    const artistName = (setlistData.artist && setlistData.artist.name) ? setlistData.artist.name : 'Unknown Artist';
    const defaultPlaylistName = `Set List (${eventDate} - ${eventCity}) ${artistName}`;
    const { playlistName } = await prompt([
        {
            type: 'input',
            name: 'playlistName',
            message: `Enter a name for your Apple Music playlist (press Enter to use default):`,
            default: defaultPlaylistName
        }
    ]);
    const finalPlaylistName = playlistName && playlistName.trim() ? playlistName.trim() : defaultPlaylistName;

    const developerToken = (new SetlistToAppleMusicConverter(config)).generateJWT();
    const chalk = await getChalk();
    console.log(chalk.yellow('\nTo get your Apple Music User Token, a browser window will open.'));
    console.log(chalk.gray('Sign in and approve access. The CLI will continue automatically once you authenticate.'));
    let authServerProcess, port;
    try {
        const result = await startAuthWebServer(developerToken);
        authServerProcess = result.child;
        port = result.port;
        let userToken;
        try {
            userToken = await pollForUserToken({ port });
            console.log(chalk.green('Received Music User Token from browser!'));
        } catch (err) {
            console.error(chalk.red('Failed to get Music User Token:'), err.message);
            if (authServerProcess) {
                try { process.kill(-authServerProcess.pid); } catch (e) { if (e.code !== 'ESRCH') throw e; }
            }
            process.exit(1);
        }
        converter.setUserToken(userToken);
        await converter.convertSetlistToPlaylist(setlistUrl, finalPlaylistName);
        if (authServerProcess) {
            try { process.kill(-authServerProcess.pid); } catch (e) { if (e.code !== 'ESRCH') throw e; }
        }
        process.exit(0);
    } catch (error) {
        if (authServerProcess) {
            try { process.kill(-authServerProcess.pid); } catch (e) { if (e.code !== 'ESRCH') throw e; }
        }
        console.error(chalk.red('Conversion failed:'), error.message);
        process.exit(1);
    }
}

// Run the script
if (require.main === module) {
    main();
}

module.exports = SetlistToAppleMusicConverter;