import type { EntityManager } from 'typeorm';
import { AppDataSource } from '../config/data_source.js';
import { PlatformAssignment } from '../entities/platform-assignment.entity.js';
import { Trip, type services } from '../entities/trip.entity.js';
import { TripStop } from '../entities/trip-stop.entity.js';
import { TripBus } from '../entities/trip-bus.entity.js';
import { TripDriver, type DriverRole } from '../entities/trip-driver.entity.js';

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

export class TripError extends Error {
  constructor(public readonly status: 404 | 409, message: string) {
    super(message);
  }
}

interface AssignPlatformInput {
  id_trip_stop: number;
  id_platform: number;
  scheduled_start: string;
  scheduled_end: string;
}

async function requireAssignableTrip(manager: EntityManager, id_trip: number): Promise<Trip> {
  const trip = await manager.findOne(Trip, {
    where: { id_trip },
    lock: { mode: 'pessimistic_write' },
  });
  if (!trip) throw new TripError(404, 'Trip not found');
  if (trip.status === 'CANCELLED' || trip.status === 'COMPLETED') {
    throw new TripError(409, 'Cannot make assignments for a cancelled or completed trip');
  }
  return trip;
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
      if (!bus) throw new TripError(404, 'Bus not found');
      if (bus.status !== 'OPERATIONAL' || bus.service !== input.service) {
        throw new TripError(409, 'Bus must be operational and match the trip service');
      }

      const [route] = await manager.query<{ id_route: number }[]>(
        'SELECT id_route FROM Route WHERE id_route = ?', [input.id_route],
      );
      if (!route) throw new TripError(404, 'Route not found');

      const segments = await manager.query<RouteSegment[]>(
        `SELECT s.estimated_travel_minutes, rs.estimated_dwell_minutes
         FROM Route_Segment rs JOIN Segment s ON s.id_segment = rs.id_segment
         WHERE rs.id_route = ? ORDER BY rs.segment_order`,
        [input.id_route],
      );
      if (segments.length === 0) throw new TripError(409, 'Route has no segments');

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
        throw new TripError(409, 'Trip arrival is outside the supported date range');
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
      if (overlap) throw new TripError(409, 'Bus already has an overlapping trip');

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

  async assignDriver(id_trip: number, id_driver: number, role: DriverRole) {
    return AppDataSource.transaction(async (manager) => {
      await requireAssignableTrip(manager, id_trip);
      // Serialize assignments for this driver before the trigger checks other trips.
      const [driver] = await manager.query<{ license_type: string }[]>(
        'SELECT license_type FROM Driver WHERE id_driver = ? FOR UPDATE', [id_driver],
      );
      if (!driver) throw new TripError(404, 'Driver not found');

      const [bus] = await manager.query<{ required_license_type: string }[]>(
        `SELECT b.required_license_type FROM Trip_Bus tb JOIN Bus b ON b.id_bus = tb.id_bus
         WHERE tb.id_trip = ? AND tb.unassigned_at IS NULL`,
        [id_trip],
      );
      if (!bus) throw new TripError(409, 'Trip has no active bus assignment');
      if (driver.license_type !== bus.required_license_type) {
        throw new TripError(409, 'Driver license type does not match the bus');
      }

      const [existing] = await manager.query<{ id_trip_driver: number }[]>(
        `SELECT id_trip_driver FROM Trip_Driver
         WHERE id_trip = ? AND unassigned_at IS NULL AND (role = ? OR id_driver = ?) LIMIT 1`,
        [id_trip, role, id_driver],
      );
      if (existing) throw new TripError(409, 'Driver or role is already assigned to this trip');

      const { id_trip_driver } = await manager.save(TripDriver, { id_trip, id_driver, role });
      return { id_trip_driver, id_trip, id_driver, role };
    });
  },

  async assignPlatform(id_trip: number, input: AssignPlatformInput) {
    return AppDataSource.transaction(async (manager) => {
      const trip = await requireAssignableTrip(manager, id_trip);
      // Serialize reservations for the platform before the trigger checks capacity.
      const [platform] = await manager.query<{ id_terminal: number }[]>(
        'SELECT id_terminal FROM Platform WHERE id_platform = ? FOR UPDATE', [input.id_platform],
      );
      if (!platform) throw new TripError(404, 'Platform not found');

      const [stop] = await manager.query<{ id_terminal: number }[]>(
        `SELECT COALESCE(outgoing.id_terminal_src, incoming.id_terminal_dst) AS id_terminal
         FROM Trip_Stop ts
         LEFT JOIN Route_Segment next_segment
           ON next_segment.id_route = ? AND next_segment.segment_order = ts.stop_order
         LEFT JOIN Segment outgoing ON outgoing.id_segment = next_segment.id_segment
         LEFT JOIN Route_Segment previous_segment
           ON previous_segment.id_route = ? AND previous_segment.segment_order + 1 = ts.stop_order
         LEFT JOIN Segment incoming ON incoming.id_segment = previous_segment.id_segment
         WHERE ts.id_trip = ? AND ts.id_trip_stop = ?`,
        [trip.id_route, trip.id_route, id_trip, input.id_trip_stop],
      );
      if (!stop) throw new TripError(404, 'Stop not found on this trip');
      if (stop.id_terminal !== platform.id_terminal) {
        throw new TripError(409, 'Platform does not belong to the terminal at this stop');
      }

      const { id_platform_assignment } = await manager.save(PlatformAssignment, {
        id_platform: input.id_platform,
        id_trip_stop: input.id_trip_stop,
        scheduled_start: new Date(input.scheduled_start.replace(' ', 'T') + 'Z'),
        scheduled_end: new Date(input.scheduled_end.replace(' ', 'T') + 'Z'),
      });
      return { id_platform_assignment, id_trip, ...input, status: 'SCHEDULED' };
    });
  },

  async cancel(id_trip: number) {
    return AppDataSource.transaction(async (manager) => {
      const trip = await manager.findOne(Trip, {
        where: { id_trip },
        lock: { mode: 'pessimistic_write' },
      });
      if (!trip) throw new TripError(404, 'Trip not found');

      if (trip.status !== 'CANCELLED') {
        await manager.update(Trip, { id_trip }, { status: 'CANCELLED' });
      }
      return { id_trip, status: 'CANCELLED' };
    });
  },
};
