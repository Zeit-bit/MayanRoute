import type { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { services } from '../entities/trip.entity.js';
import {
  TripError,
  tripRepository,
  type ScheduleTripInput,
} from '../repositories/trip.repository.js';

function isId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2_147_483_647;
}

function isService(value: unknown): value is ScheduleTripInput['service'] {
  return services.some(service => service === value);
}

function normalizeDateTime(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/.test(value)) {
    return null;
  }
  const iso = value.replace(' ', 'T') + (value.length === 16 ? ':00Z' : 'Z');
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== iso.replace('Z', '.000Z')) {
    return null;
  }
  return iso.slice(0, -1).replace('T', ' ');
}

function sendTripError(res: Response, error: unknown): void {
  if (error instanceof TripError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof QueryFailedError && error.driverError.sqlState === '45000') {
    res.status(409).json({ error: error.driverError.sqlMessage });
    return;
  }
  throw error;
}

function requestedTripId(req: Request): number {
  const id = req.params.id;
  return typeof id === 'string' && /^\d+$/.test(id) ? Number(id) : NaN;
}

export async function scheduleTrip(req: Request, res: Response): Promise<void> {
  const { id_route, id_bus, service, scheduled_departure } = req.body ?? {};
  const departure = normalizeDateTime(scheduled_departure);
  if (!isId(id_route) || !isId(id_bus) || !isService(service) || departure === null) {
    res.status(400).json({
      error: 'Provide valid id_route, id_bus, service, and a local scheduled_departure (YYYY-MM-DDTHH:mm:ss)',
    });
    return;
  }

  try {
    const trip = await tripRepository.schedule({ id_route, id_bus, service, scheduled_departure: departure });
    res.status(201).json(trip);
  } catch (error) {
    sendTripError(res, error);
  }
}

export async function assignDriver(req: Request, res: Response): Promise<void> {
  const id_trip = requestedTripId(req);
  const { id_driver, role } = req.body ?? {};
  if (!isId(id_trip) || !isId(id_driver) || (role !== 'PRIMARY' && role !== 'RELIEF')) {
    res.status(400).json({ error: 'Provide valid trip and driver IDs and a PRIMARY or RELIEF role' });
    return;
  }
  try {
    res.status(201).json(await tripRepository.assignDriver(id_trip, id_driver, role));
  } catch (error) {
    sendTripError(res, error);
  }
}

export async function assignPlatform(req: Request, res: Response): Promise<void> {
  const id_trip = requestedTripId(req);
  const { id_trip_stop, id_platform, scheduled_start, scheduled_end } = req.body ?? {};
  const start = normalizeDateTime(scheduled_start);
  const end = normalizeDateTime(scheduled_end);
  if (!isId(id_trip) || !isId(id_trip_stop) || !isId(id_platform) || !start || !end || end <= start) {
    res.status(400).json({ error: 'Provide valid trip, stop, and platform IDs and an increasing local time window' });
    return;
  }
  try {
    res.status(201).json(await tripRepository.assignPlatform(id_trip, {
      id_trip_stop, id_platform, scheduled_start: start, scheduled_end: end,
    }));
  } catch (error) {
    sendTripError(res, error);
  }
}

export async function cancelTrip(req: Request, res: Response): Promise<void> {
  const id_trip = requestedTripId(req);
  if (!isId(id_trip)) {
    res.status(400).json({ error: 'Provide a valid trip ID' });
    return;
  }
  try {
    res.json(await tripRepository.cancel(id_trip));
  } catch (error) {
    sendTripError(res, error);
  }
}
