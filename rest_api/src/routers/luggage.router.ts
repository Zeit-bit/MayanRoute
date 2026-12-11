import { Router } from 'express';
import { updateLuggageStatus } from '../controllers/luggage.controller.js';

const luggageRouter = Router();

luggageRouter.patch('/luggage/:id/status', updateLuggageStatus);

export default luggageRouter;
