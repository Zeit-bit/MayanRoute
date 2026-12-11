import { Router } from 'express';
import { assignDriver, assignPlatform, cancelTrip, scheduleTrip } from '../controllers/trip.controller.js';

const tripRouter = Router();

tripRouter.post('/trips', scheduleTrip);
tripRouter.post('/trips/:id/assign-driver', assignDriver);
tripRouter.post('/trips/:id/assign-platform', assignPlatform);
tripRouter.patch('/trips/:id/cancel', cancelTrip);

export default tripRouter;
