import { DataSource } from 'typeorm';
import { Trip } from '../entities/trip.entity.js';
import { TripStop } from '../entities/trip-stop.entity.js';
import { TripBus } from '../entities/trip-bus.entity.js';
import { TripDriver } from '../entities/trip-driver.entity.js';
import { PlatformAssignment } from '../entities/platform-assignment.entity.js';
import { Booking } from '../entities/booking.entity.js';
import { Ticket } from '../entities/ticket.entity.js';
import { TicketTransaction } from '../entities/ticket-transaction.entity.js';
import { TicketHistory } from '../entities/ticket-history.entity.js';
import { Luggage } from '../entities/luggage.entity.js';

export const AppDataSource = new DataSource({
  type: 'mysql',
  host: '127.0.0.1',
  port: 3309,
  username: 'root',
  password: 'secret',
  database: 'mayanroute_db',
  timezone: 'Z',
  entities: [Trip, TripStop, TripBus, TripDriver, PlatformAssignment, Booking, Ticket, TicketTransaction, TicketHistory, Luggage],
  synchronize: false,
});
