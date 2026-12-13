import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import authRoutes from './routes/auth.js';
import storyRoutes from './routes/stories.js';
import invitationRoutes from './routes/invitations.js';
import adminRoutes from './routes/admin.js';
import publicRoutes from './routes/public.js';
import linkPreviewRoutes from './routes/linkPreviews.js';

const app = express();

app.set('trust proxy', config.trustProxyHops);

// Security middleware
app.use(helmet());

// Log CORS config for debugging
console.log('CORS origin configured for:', config.frontendUrl);

app.use(cors({
  origin: config.frontendUrl || true,
  credentials: true,
}));

// Logging
if (config.nodeEnv === 'development') {
  app.use(morgan('dev'));
}

// Body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API routes
app.use('/api', apiLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/stories', storyRoutes);
app.use('/api/invitations', invitationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/public', publicRoutes);

// Shared links, which need their own previews
app.use(['/s', '/join'], apiLimiter);
app.use(linkPreviewRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler (must be last)
app.use(errorHandler);

// Start server
const PORT = config.port;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Environment: ${config.nodeEnv}`);
});

export default app;
