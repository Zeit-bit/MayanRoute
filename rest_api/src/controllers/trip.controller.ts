import type { Request, Response } from 'express';
import { services } from '../entities/trip.entity.js';
import {
  TripSchedulingError,
  tripRepository,
  type ScheduleTripInput,
} from '../repositories/trip.repository.js';

function isId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2_147_483_647;
}

function isService(value: unknown): value is ScheduleTripInput['service'] {
  return services.some(service => service === value);
}

function normalizeDeparture(value: unknown): string | null {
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

export async function scheduleTrip(req: Request, res: Response): Promise<void> {
  const { id_route, id_bus, service, scheduled_departure } = req.body ?? {};
  const departure = normalizeDeparture(scheduled_departure);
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
    if (!(error instanceof TripSchedulingError)) throw error;
    res.status(error.status).json({ error: error.message });
  }
}
