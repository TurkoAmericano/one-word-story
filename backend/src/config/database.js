import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

// Use SSL in production. Certificate checks are opt-in because AWS RDS uses a
// private CA; hosts with public certificates (Neon) should set this to true.
const sslConfig = process.env.NODE_ENV === 'production'
  ? { rejectUnauthorized: process.env.DATABASE_SSL_VERIFY === 'true' }
  : false;

// Remove sslmode from connection string if present (we handle SSL via config)
// without breaking any parameters that follow it
const connectionString = process.env.DATABASE_URL?.replace(
  /([?&])sslmode=[^&]*(&|$)/,
  (_match, prefix, suffix) => (suffix ? prefix : '')
);

// Create connection pool
const pool = new Pool({
  connectionString,
  max: parseInt(process.env.DATABASE_POOL_MAX || '20', 10), // Maximum number of clients in the pool
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000, // Serverless databases can take a moment to wake up
  ssl: sslConfig,
});

// The pool discards a broken idle client and opens a new one when needed, so
// a dropped connection (such as the database going to sleep) is not fatal
pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
});

// Test connection
pool.query('SELECT NOW()', (err, res) => {
  if (err) {
    console.error('Database connection error:', err);
  } else {
    console.log('Database connected successfully at', res.rows[0].now);
  }
});

export default pool;
