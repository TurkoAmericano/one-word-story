// Receives Cloud Billing budget messages from Pub/Sub and disconnects billing
// from the project once spending passes the budget. No dependencies.
const http = require('node:http');

const project = process.env.GUARDED_PROJECT;
if (!project) throw new Error('GUARDED_PROJECT is required');

const METADATA_URL = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';
const BILLING_URL = `https://cloudbilling.googleapis.com/v1/projects/${project}/billingInfo`;

async function disableBilling() {
  const tokenResponse = await fetch(METADATA_URL, { headers: { 'Metadata-Flavor': 'Google' } });
  if (!tokenResponse.ok) throw new Error(`Token request failed: ${tokenResponse.status}`);
  const { access_token: token } = await tokenResponse.json();

  const response = await fetch(BILLING_URL, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ billingAccountName: '' }),
  });
  if (!response.ok) {
    throw new Error(`Disabling billing failed: ${response.status} ${await response.text()}`);
  }
}

async function handleBudgetMessage(body) {
  const { message } = JSON.parse(body);
  const budget = JSON.parse(Buffer.from(message.data, 'base64').toString('utf8'));
  const cost = Number(budget.costAmount);
  const limit = Number(budget.budgetAmount);
  if (!Number.isFinite(cost) || !Number.isFinite(limit) || limit <= 0) {
    throw new Error('Message has no valid cost and budget');
  }

  console.log(`Spent ${cost} of ${limit} ${budget.currencyCode}`);
  if (cost <= limit) return;

  await disableBilling();
  console.error(`Budget passed: billing disabled for ${project}`);
}

const server = http.createServer(async (req, res) => {
  try {
    let body = '';
    for await (const chunk of req) body += chunk;
    await handleBudgetMessage(body);
    res.writeHead(204).end();
  } catch (error) {
    // An error status makes Pub/Sub send the message again
    console.error(error);
    res.writeHead(500).end();
  }
});

server.listen(process.env.PORT || 8080);
