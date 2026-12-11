import { randomUUID } from 'node:crypto';
import { In, Not, type EntityManager } from 'typeorm';
import { AppDataSource } from '../config/data_source.js';
import { Booking } from '../entities/booking.entity.js';
import { Luggage } from '../entities/luggage.entity.js';
import { TicketHistory } from '../entities/ticket-history.entity.js';
import { Ticket } from '../entities/ticket.entity.js';
import { TicketTransaction } from '../entities/ticket-transaction.entity.js';
import { Trip } from '../entities/trip.entity.js';
import { TripStop } from '../entities/trip-stop.entity.js';

export interface TicketInput {
  id_trip: number;
  seat_number: number;
  origin_stop_order: number;
  destination_stop_order: number;
}

export type TicketChange = Partial<Omit<TicketInput, 'id_trip'>>;

interface Section {
  input: TicketInput;
  originTerminal: number;
  destinationTerminal: number;
  departure: Date;
  arrival: Date;
}

interface TicketSection extends Section {
  baseFareCents: number;
}

interface SegmentFare {
  id_terminal_src: number;
  id_terminal_dst: number;
  fare: string | null;
}

interface Discount {
  id_discount: number;
  percentage: string;
}

export class TicketError extends Error {
  constructor(public readonly status: 400 | 404 | 409, message: string) {
    super(message);
  }
}

async function validateSeat(manager: EntityManager, id_trip: number, seat_number: number): Promise<void> {
  const [bus] = await manager.query<{ capacity: number }[]>(
    `SELECT b.capacity FROM Trip_Bus tb JOIN Bus b ON b.id_bus = tb.id_bus
     WHERE tb.id_trip = ? AND tb.unassigned_at IS NULL`,
    [id_trip],
  );
  if (!bus) throw new TicketError(409, 'Trip has no active bus assignment');
  if (seat_number > bus.capacity) throw new TicketError(400, 'Seat number exceeds bus capacity');
}

async function readSection(manager: EntityManager, trip: Trip, input: TicketInput) {
  const stops = await manager.findBy(TripStop, {
    id_trip: trip.id_trip,
    stop_order: In([input.origin_stop_order, input.destination_stop_order]),
  });
  const origin = stops.find(stop => stop.stop_order === input.origin_stop_order);
  const destination = stops.find(stop => stop.stop_order === input.destination_stop_order);
  if (!origin?.scheduled_departure || !destination?.scheduled_arrival) {
    throw new TicketError(400, 'Requested stops do not form a valid section of the trip');
  }

  const segments = await manager.query<SegmentFare[]>(
    `SELECT s.id_terminal_src, s.id_terminal_dst, sf.fare
     FROM Route_Segment rs JOIN Segment s ON s.id_segment = rs.id_segment
     LEFT JOIN Segment_Fare sf ON sf.id_segment = rs.id_segment AND sf.service = ?
     WHERE rs.id_route = ? AND rs.segment_order >= ? AND rs.segment_order < ?
     ORDER BY rs.segment_order`,
    [trip.service, trip.id_route, input.origin_stop_order, input.destination_stop_order],
  );
  const first = segments[0];
  const last = segments.at(-1);
  if (!first || !last || segments.length !== input.destination_stop_order - input.origin_stop_order) {
    throw new TicketError(409, 'Trip section has incomplete route segments');
  }

  return {
    section: {
      input,
      originTerminal: first.id_terminal_src,
      destinationTerminal: last.id_terminal_dst,
      departure: origin.scheduled_departure,
      arrival: destination.scheduled_arrival,
    },
    segments,
  };
}

async function priceSection(manager: EntityManager, trip: Trip, input: TicketInput): Promise<TicketSection> {
  const { section, segments } = await readSection(manager, trip, input);
  let baseFareCents = 0;
  for (const segment of segments) {
    if (segment.fare === null) throw new TicketError(409, 'A segment fare is missing for this service');
    baseFareCents += Math.round(Number(segment.fare) * 100);
  }
  if (baseFareCents > 9_999_999_999) throw new TicketError(409, 'Section fare exceeds the supported amount');
  return { ...section, baseFareCents };
}

function isReturn(outbound: Section, returning: Section): boolean {
  return outbound !== returning
    && outbound.originTerminal === returning.destinationTerminal
    && outbound.destinationTerminal === returning.originTerminal
    && returning.departure > outbound.arrival;
}

async function readDiscounts(manager: EntityManager, id_passenger: number) {
  const [passengerDiscount] = await manager.query<Discount[]>(
    `SELECT d.id_discount, d.percentage
     FROM Passenger_Discount pd JOIN Discount d ON d.id_discount = pd.id_discount
     WHERE pd.id_passenger = ? AND d.type = 'PASSENGER'
     ORDER BY d.percentage DESC, d.id_discount LIMIT 1`,
    [id_passenger],
  );
  const [roundTripDiscount] = await manager.query<Discount[]>(
    "SELECT id_discount, percentage FROM Discount WHERE type = 'PURCHASE' AND name = 'Round Trip'",
  );
  return { passengerDiscount, roundTripDiscount };
}

function calculateFare(baseFareCents: number, discount: Discount | undefined) {
  const percentage = discount?.percentage ?? '0.00';
  const basisPoints = Math.round(Number(percentage) * 100);
  const finalFareCents = Math.round(baseFareCents * (10_000 - basisPoints) / 10_000);
  return {
    base_fare: (baseFareCents / 100).toFixed(2),
    id_discount: discount?.id_discount ?? null,
    applied_discount_percentage: percentage,
    final_fare: (finalFareCents / 100).toFixed(2),
  };
}

async function recordFareDifference(manager: EntityManager, id_ticket: number, before: string, after: string) {
  const difference = Math.round(Number(after) * 100) - Math.round(Number(before) * 100);
  if (difference === 0) return;
  await manager.save(TicketTransaction, {
    id_ticket,
    transaction_type: difference > 0 ? 'PAYMENT' : 'REFUND',
    amount: (Math.abs(difference) / 100).toFixed(2),
  });
}

async function withActiveTicket<T>(
  id_ticket: number,
  operation: (manager: EntityManager, ticket: Ticket, trip: Trip) => Promise<T>,
): Promise<T> {
  const existing = await AppDataSource.getRepository(Ticket).findOneBy({ id_ticket });
  if (!existing) throw new TicketError(404, 'Ticket not found');

  return AppDataSource.transaction(async manager => {
    // Use the same trip lock as ticket sales and cancellation, before locking the ticket.
    const trip = await manager.findOne(Trip, {
      where: { id_trip: existing.id_trip },
      lock: { mode: 'pessimistic_write' },
    });
    const ticket = await manager.findOne(Ticket, {
      where: { id_ticket, id_trip: existing.id_trip },
      lock: { mode: 'pessimistic_write' },
    });
    if (!trip || !ticket) throw new TicketError(404, 'Ticket not found');
    if (ticket.status === 'CANCELLED' || trip.status === 'CANCELLED' || trip.status === 'COMPLETED') {
      throw new TicketError(409, 'Ticket is not active on an open trip');
    }
    return operation(manager, ticket, trip);
  });
}

function selectDiscount(passenger: Discount | undefined, roundTrip: Discount | undefined): Discount | undefined {
  if (!passenger || !roundTrip) return passenger ?? roundTrip;
  const difference = Number(roundTrip.percentage) - Number(passenger.percentage);
  return difference > 0 || (difference === 0 && roundTrip.id_discount < passenger.id_discount)
    ? roundTrip
    : passenger;
}

export const ticketRepository = {
  async sell(id_passenger: number, inputs: TicketInput[]) {
    return AppDataSource.transaction(async manager => {
      const trips = new Map<number, Trip>();
      // Lock trips in ID order before reading availability so concurrent sales are serialized.
      const tripIds = [...new Set(inputs.map(ticket => ticket.id_trip))].sort((a, b) => a - b);
      for (const id_trip of tripIds) {
        const trip = await manager.findOne(Trip, { where: { id_trip }, lock: { mode: 'pessimistic_write' } });
        if (!trip) throw new TicketError(404, 'Trip not found');
        if (trip.status === 'CANCELLED' || trip.status === 'COMPLETED') {
          throw new TicketError(409, 'Cannot sell tickets for a cancelled or completed trip');
        }
        trips.set(id_trip, trip);
      }

      const [passenger] = await manager.query<{ id_passenger: number }[]>(
        'SELECT id_passenger FROM Passenger WHERE id_passenger = ?', [id_passenger],
      );
      if (!passenger) throw new TicketError(404, 'Passenger not found');

      const { passengerDiscount, roundTripDiscount } = await readDiscounts(manager, id_passenger);

      const sections = [];
      for (const input of inputs) {
        const trip = trips.get(input.id_trip)!;
        await validateSeat(manager, trip.id_trip, input.seat_number);
        sections.push(await priceSection(manager, trip, input));
      }

      const { id_booking } = await manager.getRepository(Booking).save({});
      const tickets = [];
      for (const section of sections) {
        const hasReturn = sections.some(other => isReturn(section, other) || isReturn(other, section));
        const discount = selectDiscount(passengerDiscount, hasReturn ? roundTripDiscount : undefined);
        const ticket = {
          ...section.input,
          id_booking,
          id_passenger,
          ...calculateFare(section.baseFareCents, discount),
          status: 'ISSUED' as const,
        };
        const { id_ticket } = await manager.save(Ticket, ticket);
        await recordFareDifference(manager, id_ticket, '0.00', ticket.final_fare);
        tickets.push({ id_ticket, ...ticket });
      }

      return { id_booking, tickets };
    });
  },

  async changeSeat(id_ticket: number, change: TicketChange) {
    return withActiveTicket(id_ticket, async (manager, ticket, trip) => {
      const seat_number = change.seat_number ?? ticket.seat_number;
      const origin_stop_order = change.origin_stop_order ?? ticket.origin_stop_order;
      const destination_stop_order = change.destination_stop_order ?? ticket.destination_stop_order;
      if (destination_stop_order <= origin_stop_order) {
        throw new TicketError(400, 'Destination stop must follow the origin stop');
      }

      const destinationChanged = destination_stop_order !== ticket.destination_stop_order;
      const sectionChanged = destinationChanged || origin_stop_order !== ticket.origin_stop_order;
      if (!sectionChanged && seat_number === ticket.seat_number) return ticket;

      let fare = {
        base_fare: ticket.base_fare,
        id_discount: ticket.id_discount,
        applied_discount_percentage: ticket.applied_discount_percentage,
        final_fare: ticket.final_fare,
      };
      if (sectionChanged) {
        // Serialize section changes within a booking before looking up its other tickets.
        await manager.findOne(Booking, {
          where: { id_booking: ticket.id_booking },
          lock: { mode: 'pessimistic_write' },
        });
      }
      await validateSeat(manager, trip.id_trip, seat_number);
      if (destinationChanged && await manager.existsBy(Luggage, { id_ticket })) {
        throw new TicketError(409, 'Cannot change the destination of a ticket with documented luggage');
      }
      if (sectionChanged) {
        const section = await priceSection(manager, trip, {
          id_trip: trip.id_trip, seat_number, origin_stop_order, destination_stop_order,
        });
        const { passengerDiscount, roundTripDiscount } = await readDiscounts(manager, ticket.id_passenger);
        let eligibleReturn: Discount | undefined;
        if (roundTripDiscount) {
          const others = await manager.findBy(Ticket, {
            id_booking: ticket.id_booking,
            id_passenger: ticket.id_passenger,
            id_ticket: Not(id_ticket),
            status: Not('CANCELLED'),
          });
          for (const other of others) {
            const otherTrip = await manager.findOneByOrFail(Trip, { id_trip: other.id_trip });
            const { section: otherSection } = await readSection(manager, otherTrip, other);
            if (isReturn(section, otherSection) || isReturn(otherSection, section)) {
              eligibleReturn = roundTripDiscount;
              break;
            }
          }
        }
        fare = calculateFare(section.baseFareCents, selectDiscount(passengerDiscount, eligibleReturn));
      }

      await manager.save(TicketHistory, {
        id_ticket,
        previous_id_trip: ticket.id_trip,
        previous_seat_number: ticket.seat_number,
        previous_origin_stop_order: ticket.origin_stop_order,
        previous_destination_stop_order: ticket.destination_stop_order,
        previous_base_fare: ticket.base_fare,
        previous_id_discount: ticket.id_discount,
        previous_discount_percentage: ticket.applied_discount_percentage,
        previous_final_fare: ticket.final_fare,
        previous_status: ticket.status,
      });
      const changes = { seat_number, origin_stop_order, destination_stop_order, ...fare };
      await manager.update(Ticket, { id_ticket }, changes);
      await recordFareDifference(manager, id_ticket, ticket.final_fare, fare.final_fare);
      return { ...ticket, ...changes };
    });
  },

  async documentLuggage(id_ticket: number, description: string, weight_kg: string) {
    return withActiveTicket(id_ticket, async manager => {
      const luggage = {
        id_ticket,
        tag_code: randomUUID(),
        description,
        weight_kg,
        status: 'DOCUMENTED' as const,
      };
      const { id_luggage } = await manager.save(Luggage, luggage);
      return { id_luggage, ...luggage };
    });
  },
};
