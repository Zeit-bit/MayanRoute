import { AppDataSource } from '../config/data_source.js';
import { Trip, type services } from '../entities/trip.entity.js';
import { TripStop } from '../entities/trip-stop.entity.js';
import { TripBus } from '../entities/trip-bus.entity.js';

export interface ScheduleTripInput {
  id_route: number;
  id_bus: number;
  service: typeof services[number];
  scheduled_departure: string;
}

interface RouteSegment {
  estimated_travel_minutes: number;
  estimated_dwell_minutes: number;
}

export class TripSchedulingError extends Error {
  constructor(public readonly status: 404 | 409, message: string) {
    super(message);
  }
}

function formatDateTime(date: Date): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export const tripRepository = {
  async schedule(input: ScheduleTripInput) {
    return AppDataSource.transaction(async (manager) => {
      const [bus] = await manager.query<{ service: string; status: string }[]>(
        'SELECT service, status FROM Bus WHERE id_bus = ? FOR UPDATE',
        [input.id_bus],
      );
      if (!bus) throw new TripSchedulingError(404, 'Bus not found');
      if (bus.status !== 'OPERATIONAL' || bus.service !== input.service) {
        throw new TripSchedulingError(409, 'Bus must be operational and match the trip service');
      }

      const [route] = await manager.query<{ id_route: number }[]>(
        'SELECT id_route FROM Route WHERE id_route = ?', [input.id_route],
      );
      if (!route) throw new TripSchedulingError(404, 'Route not found');

      const segments = await manager.query<RouteSegment[]>(
        `SELECT s.estimated_travel_minutes, rs.estimated_dwell_minutes
         FROM Route_Segment rs JOIN Segment s ON s.id_segment = rs.id_segment
         WHERE rs.id_route = ? ORDER BY rs.segment_order`,
        [input.id_route],
      );
      if (segments.length === 0) throw new TripSchedulingError(409, 'Route has no segments');

      // Encode local wall-clock values as UTC so the driver writes the same DATETIME fields.
      const scheduledDeparture = new Date(input.scheduled_departure.replace(' ', 'T') + 'Z');
      let departure = scheduledDeparture.getTime();
      let arrival: Date | null = null;
      const stops = segments.map((segment, stop_order) => {
        if (arrival !== null) departure += segment.estimated_dwell_minutes * 60_000;
        const stop = {
          stop_order,
          scheduled_arrival: arrival,
          scheduled_departure: new Date(departure),
        };
        departure += segment.estimated_travel_minutes * 60_000;
        arrival = new Date(departure);
        return stop;
      });
      const scheduledArrival = new Date(departure);
      if (scheduledArrival.getUTCFullYear() > 9999) {
        throw new TripSchedulingError(409, 'Trip arrival is outside the supported date range');
      }
      const scheduled_arrival = formatDateTime(scheduledArrival);

      const [overlap] = await manager.query<{ id_trip: number }[]>(
        `SELECT t.id_trip
         FROM Trip_Bus tb JOIN Trip t ON t.id_trip = tb.id_trip
         WHERE tb.id_bus = ? AND tb.unassigned_at IS NULL AND t.status <> 'CANCELLED'
           AND t.scheduled_departure < ? AND t.scheduled_arrival > ?
         LIMIT 1`,
        [input.id_bus, scheduled_arrival, input.scheduled_departure],
      );
      if (overlap) throw new TripSchedulingError(409, 'Bus already has an overlapping trip');

      const { id_trip } = await manager.save(Trip, {
        id_route: input.id_route,
        service: input.service,
        scheduled_departure: scheduledDeparture,
        scheduled_arrival: scheduledArrival,
      });

      const itinerary = [
        ...stops,
        { stop_order: segments.length, scheduled_arrival: scheduledArrival, scheduled_departure: null },
      ];
      const tripStops = [];
      for (const stop of itinerary) {
        const { id_trip_stop } = await manager.save(TripStop, { id_trip, ...stop });
        tripStops.push({
          id_trip_stop,
          stop_order: stop.stop_order,
          scheduled_arrival: stop.scheduled_arrival && formatDateTime(stop.scheduled_arrival),
          scheduled_departure: stop.scheduled_departure && formatDateTime(stop.scheduled_departure),
        });
      }

      await manager.save(TripBus, { id_trip, id_bus: input.id_bus });

      return { id_trip, ...input, scheduled_arrival, status: 'SCHEDULED', stops: tripStops };
    });
  },
};
