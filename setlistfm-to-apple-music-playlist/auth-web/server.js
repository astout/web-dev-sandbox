const fastify = require('fastify')({ logger: false });
const fs = require('fs');
const path = require('path');

let userToken = null;

// Accept developer token as an argument or env var
const developerToken = process.env.APPLE_DEVELOPER_TOKEN || process.argv[2];
if (!developerToken) {
  console.error('Missing developer token. Pass as env var APPLE_DEVELOPER_TOKEN or as first argument.');
  process.exit(1);
}

// Accept port as env var or argument
const port = process.env.PORT || process.argv[3] || 3000;

const htmlPath = path.join(__dirname, 'index.html');

fastify.get('/', async (request, reply) => {
  let html = fs.readFileSync(htmlPath, 'utf8');
  html = html.replace('REPLACE_WITH_DEVELOPER_TOKEN', developerToken);
  reply.type('text/html').send(html);
});

// Endpoint to receive the user token from the web page
fastify.post('/token', async (request, reply) => {
  const { token } = request.body;
  if (typeof token === 'string' && token.length > 10) {
    userToken = token;
    reply.send({ status: 'ok' });
  } else {
    reply.status(400).send({ status: 'error', message: 'Invalid token' });
  }
});

// Endpoint for the CLI to poll for the token
fastify.get('/token', async (request, reply) => {
  if (userToken) {
    reply.send({ token: userToken });
  } else {
    reply.status(404).send({ token: null });
  }
});

// Serve any other static files (if needed in future)
fastify.register(require('@fastify/static'), {
  root: __dirname,
  prefix: '/static/',
  decorateReply: false
});

// Clear any old token on server start
userToken = null;

fastify.listen({ port, host: '0.0.0.0' }, (err, address) => {
  if (err) {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${port} is already in use.`);
    } else {
      console.error(err);
    }
    process.exit(1);
  }
  console.log(`Auth web server running at ${address}`);
}); 