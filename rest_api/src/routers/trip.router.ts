import { Router } from 'express';
import { assignDriver, assignPlatform, scheduleTrip } from '../controllers/trip.controller.js';

const tripRouter = Router();

tripRouter.post('/trips', scheduleTrip);
tripRouter.post('/trips/:id/assign-driver', assignDriver);
tripRouter.post('/trips/:id/assign-platform', assignPlatform);

export default tripRouter;
