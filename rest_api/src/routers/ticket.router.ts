import { Router } from 'express';
import { changeTicketSeat, documentTicketLuggage, sellTickets } from '../controllers/ticket.controller.js';

const ticketRouter = Router();

ticketRouter.post('/tickets', sellTickets);
ticketRouter.patch('/tickets/:id/change-seat', changeTicketSeat);
ticketRouter.post('/tickets/:id/luggage', documentTicketLuggage);

export default ticketRouter;
