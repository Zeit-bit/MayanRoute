import express from 'express';
import tripRouter from './routers/trip.router.js';
import ticketRouter from './routers/ticket.router.js';

const app = express();

app.use(express.json());
app.use('/api', tripRouter);
app.use('/api', ticketRouter);

export default app;
