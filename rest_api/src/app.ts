import express from 'express';
import tripRouter from './routers/trip.router.js';

const app = express();

app.use(express.json());
app.use('/api', tripRouter);

export default app;
