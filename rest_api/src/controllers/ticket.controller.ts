import type { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { TicketError, ticketRepository, type TicketChange, type TicketInput } from '../repositories/ticket.repository.js';

function isInteger(value: unknown, minimum: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= minimum && value <= 2_147_483_647;
}

function isTicketInput(value: unknown): value is TicketInput {
  if (!value || typeof value !== 'object') return false;
  const ticket = value as Partial<TicketInput>;
  return isInteger(ticket.id_trip, 1)
    && isInteger(ticket.seat_number, 1)
    && isInteger(ticket.origin_stop_order, 0)
    && isInteger(ticket.destination_stop_order, ticket.origin_stop_order + 1);
}

function requestedTicketId(req: Request): number {
  const id = req.params.id;
  return typeof id === 'string' && /^\d+$/.test(id) ? Number(id) : NaN;
}

function sendTicketError(res: Response, error: unknown): void {
  if (error instanceof TicketError) {
    res.status(error.status).json({ error: error.message });
  } else if (error instanceof QueryFailedError && error.driverError.sqlState === '45000') {
    res.status(409).json({ error: error.driverError.sqlMessage });
  } else {
    throw error;
  }
}

export async function sellTickets(req: Request, res: Response): Promise<void> {
  const { id_passenger, tickets } = req.body ?? {};
  if (!isInteger(id_passenger, 1) || !Array.isArray(tickets) || !tickets.length || !tickets.every(isTicketInput)) {
    res.status(400).json({ error: 'Provide a valid id_passenger and at least one ticket with a trip, seat, and increasing stop orders' });
    return;
  }

  const inputs = tickets.map(({ id_trip, seat_number, origin_stop_order, destination_stop_order }) => ({
    id_trip, seat_number, origin_stop_order, destination_stop_order,
  }));
  try {
    const booking = await ticketRepository.sell(id_passenger, inputs);
    res.status(201).json(booking);
  } catch (error) {
    sendTicketError(res, error);
  }
}

export async function changeTicketSeat(req: Request, res: Response): Promise<void> {
  const id_ticket = requestedTicketId(req);
  const { id_trip, seat_number, origin_stop_order, destination_stop_order } = req.body ?? {};
  if (!isInteger(id_ticket, 1) || id_trip !== undefined
      || (seat_number === undefined && origin_stop_order === undefined && destination_stop_order === undefined)
      || (seat_number !== undefined && !isInteger(seat_number, 1))
      || (origin_stop_order !== undefined && !isInteger(origin_stop_order, 0))
      || (destination_stop_order !== undefined && !isInteger(destination_stop_order, 1))) {
    res.status(400).json({ error: 'Provide a valid ticket ID and a seat or stop order change on the same trip' });
    return;
  }
  const change: TicketChange = {};
  if (seat_number !== undefined) change.seat_number = seat_number;
  if (origin_stop_order !== undefined) change.origin_stop_order = origin_stop_order;
  if (destination_stop_order !== undefined) change.destination_stop_order = destination_stop_order;

  try {
    res.json(await ticketRepository.changeSeat(id_ticket, change));
  } catch (error) {
    sendTicketError(res, error);
  }
}

export async function documentTicketLuggage(req: Request, res: Response): Promise<void> {
  const id_ticket = requestedTicketId(req);
  const { description, weight_kg } = req.body ?? {};
  const label = typeof description === 'string' ? description.trim() : '';
  if (!isInteger(id_ticket, 1) || !label || [...label].length > 255
      || typeof weight_kg !== 'number' || !Number.isFinite(weight_kg)
      || weight_kg <= 0 || weight_kg > 9999.99 || Number(weight_kg.toFixed(2)) !== weight_kg) {
    res.status(400).json({ error: 'Provide a valid ticket ID, a description, and a positive weight in kg with up to two decimals' });
    return;
  }
  try {
    const luggage = await ticketRepository.documentLuggage(id_ticket, label, weight_kg.toFixed(2));
    res.status(201).json(luggage);
  } catch (error) {
    sendTicketError(res, error);
  }
}
