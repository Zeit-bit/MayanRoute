import { Router } from 'express';
import { scheduleTrip } from '../controllers/trip.controller.js';

const tripRouter = Router();

tripRouter.post('/trips', scheduleTrip);

export default tripRouter;
